import { type Checks, type Context, list } from './context.mts'

const SEC = 'Security'
const RESPONSE_CALL = 'NextResponse.json('
const SECRET =
  /(AIza[0-9A-Za-z_-]{35}|sk-[A-Za-z0-9]{20,}|-----BEGIN (RSA |EC )?PRIVATE KEY-----|"private_key"\s*:\s*"-----)/
const LEAK = /\b(err|error|e|ex)\w*\.(message|stack)\b|\berrorMsg\b|\bmessage:\s*(err|error)\b/
const BODY_ID = new RegExp(
  String.raw`\bbody\.(actorRole|actorName|userId|role|ownerId)\b|` +
    String.raw`const\s*\{[^}]*\b(actorRole|actorName|userId)\b[^}]*\}\s*=\s*(body|await\s+req\.json\(\))|` +
    String.raw`\b(actorRole|actorName)\b\s*=\s*body`,
)

function secretChecks(ctx: Context, { check }: Checks): void {
  const noServerOnly = ctx.routes.filter((f) => !/['"]server-only['"]/.test(ctx.read(f)))
  const detail = `${noServerOnly.length}/${ctx.routes.length} routes lack it: ${list(noServerOnly)}`
  check(SEC, "'server-only' in every route", ctx.routes.length === 0 || noServerOnly.length === 0, detail)
  check(SEC, '.env.example exists', ctx.exists('.env.example'), 'add .env.example with placeholders')
  check(SEC, '.env ignored by git', /^\.env/m.test(ctx.read('.gitignore')), 'add .env* to .gitignore')
  const scanned = (f: string): boolean => !/\.(png|jpg|jpeg|webp|ico|lock)$|package-lock\.json$/.test(f)
  const secretHits = ctx.files.filter((f) => scanned(f) && SECRET.test(ctx.read(f)))
  check(SEC, 'no secrets committed', secretHits.length === 0, `possible secrets in: ${list(secretHits)}`)
}

function headerChecks(ctx: Context, { check }: Checks): void {
  const nextCfg = ctx.files.find((f) => /^next\.config\.(js|mjs|ts)$/.test(f))
  const cfgText = nextCfg ? ctx.read(nextCfg) : ''
  check(
    SEC,
    'Content-Security-Policy header',
    /Content-Security-Policy/i.test(cfgText),
    'add a CSP header in next.config',
  )
  const wildcard = /(camera|microphone|geolocation)\s*=\s*\*/.test(cfgText)
  check(SEC, 'Permissions-Policy has no wildcard', !wildcard, 'use camera=(self) etc., never =*')
  const framing = /X-Frame-Options|frame-ancestors/i.test(cfgText)
  check(SEC, 'X-Frame-Options / frame-ancestors set', framing, 'add X-Frame-Options or frame-ancestors')
}

/** End index of the NextResponse.json( call that starts at `start`. */
function callEnd(t: string, start: number): number {
  let depth = 0
  let k = start + RESPONSE_CALL.length - 1
  for (; k < t.length; k++) {
    if (t[k] === '(') depth++
    else if (t[k] === ')') {
      if (depth === 0) break
      depth--
    }
  }
  return k
}

function leakingRoutes(ctx: Context): string[] {
  const leaks: string[] = []
  for (const f of ctx.routes) {
    const t = ctx.read(f)
    for (let i = t.indexOf(RESPONSE_CALL); i !== -1; i = t.indexOf(RESPONSE_CALL, i + 1)) {
      if (LEAK.test(t.slice(i, callEnd(t, i)))) leaks.push(f)
    }
  }
  return [...new Set(leaks)]
}

function routeChecks(ctx: Context, { check, warn }: Checks): void {
  const leakFiles = leakingRoutes(ctx)
  const leakDetail = `${leakFiles.length} routes leak error text: ${list(leakFiles)}`
  check(SEC, 'responses never expose err.message/stack', leakFiles.length === 0, leakDetail)
  const bodyId = ctx.routes.filter((f) => BODY_ID.test(ctx.read(f)))
  const idDetail = `${bodyId.length} routes read actor identity from body: ${list(bodyId)}`
  check(SEC, 'identity not taken from request body', bodyId.length === 0, idDetail)
  const firstRec = ctx.routes.filter((f) => /\b\w+s\[0\]\??\.id\b/.test(ctx.read(f)))
  const firstDetail = `routes fall back to items[0]: ${list(firstRec)}`
  warn(SEC, 'no "first record" fallback for ownership', firstRec.length === 0, firstDetail)
  const mutating = (f: string): boolean =>
    /\bexport\s+(async\s+function|const)\s+(POST|PUT|PATCH)\b|handle(POST|PUT|PATCH)\b/.test(ctx.read(f))
  const noZod = ctx.routes.filter((f) => mutating(f) && !/(safeParse|\.parse\()/.test(ctx.read(f)))
  check(SEC, 'Zod on every mutating route', noZod.length === 0, `no schema parse in: ${list(noZod)}`)
  if (ctx.deps['firebase-admin'] || ctx.deps.firebase) {
    const denyAll = /allow\s+read,\s*write:\s*if\s+false/.test(ctx.read('firestore.rules'))
    check(SEC, 'firestore.rules denies client access', denyAll, 'add deny-all firestore.rules')
  }
}

export function securityChecks(ctx: Context, checks: Checks): void {
  secretChecks(ctx, checks)
  headerChecks(ctx, checks)
  routeChecks(ctx, checks)
}
