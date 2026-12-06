#!/usr/bin/env node
// Hack2Skill pre-submit gate. Usage: node scripts/score-check.mjs [--static] [--root=DIR]
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
const STATIC = args.includes('--static')
const rootArg = args.find((a) => a.startsWith('--root='))
const ROOT = path.resolve(rootArg ? rootArg.slice(7) : process.cwd())
const IGNORE = new Set(['node_modules', '.next', '.git', 'dist', 'coverage', '.vercel', 'out', 'build'])
const DIMS = ['Code Quality', 'Security', 'Efficiency', 'Testing', 'Accessibility', 'Problem Alignment']
const results = []
const add = (dim, name, status, detail = '') => results.push({ dim, name, status, detail })
const check = (dim, name, ok, detail = '', level = 'fail') => add(dim, name, ok ? 'pass' : level, ok ? '' : detail)

const walk = (dir, out = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE.has(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else out.push(path.relative(ROOT, full).split(path.sep).join('/'))
  }
  return out
}
const read = (rel) => { try { return fs.readFileSync(path.join(ROOT, rel), 'utf8') } catch { return '' } }
const exists = (rel) => fs.existsSync(path.join(ROOT, rel))
const stripComments = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
const list = (items, n = 5) => items.slice(0, n).join('; ') + (items.length > n ? ` ... (+${items.length - n} more)` : '')

const files = walk(ROOT)
const isTest = (f) => /(__tests__|\.test\.|\.spec\.|^tests?\/|\/tests?\/)/.test(f)
const code = files.filter((f) => /\.(ts|tsx|js|jsx|mjs)$/.test(f) && !/\.d\.ts$/.test(f))
const appCode = code.filter((f) => !isTest(f) && (f.startsWith('src') || f.startsWith('app')))
const testCode = code.filter(isTest)
const routes = files.filter((f) => /(^|\/)app\/api\/.*route\.(ts|js)$/.test(f))
const docs = files.filter((f) => /\.md$/i.test(f) && !f.includes('/'))
let pkg = {}
try { pkg = JSON.parse(read('package.json')) } catch { /* no package.json */ }
const scripts = pkg.scripts ?? {}
const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) }
const allDocsText = docs.map((d) => [d, read(d)])

const run = (dim, name, cmd, level = 'fail') => {
  try { execSync(cmd, { cwd: ROOT, stdio: 'pipe', timeout: 600000 }); add(dim, name, 'pass') }
  catch (e) {
    const out = `${e.stdout ?? ''}${e.stderr ?? ''}`.trim().split('\n').slice(-6).join(' | ')
    add(dim, name, level, out || String(e.message))
  }
}
if (!STATIC) {
  if (scripts.lint) run('Code Quality', 'npm run lint passes with zero warnings', 'npm run lint --silent -- --max-warnings 0')
  run('Code Quality', 'typecheck passes', scripts.typecheck ? 'npm run typecheck --silent' : 'npx tsc --noEmit')
  if (scripts.test) run('Testing', 'unit/API tests pass', 'npm test --silent')
  if (scripts['test:e2e']) run('Testing', 'E2E tests pass', 'npm run test:e2e --silent')
  if (scripts.build) run('Code Quality', 'production build passes', 'npm run build --silent')
  run('Security', 'npm audit (high+)', 'npm audit --audit-level=high', 'warn')
}

// ---- Code Quality ----
const CQ = 'Code Quality'
const tsconfig = read('tsconfig.json')
check(CQ, 'tsconfig strict: true', /"strict"\s*:\s*true/.test(tsconfig), 'enable "strict": true')
check(CQ, 'noUnusedLocals enabled', /"noUnusedLocals"\s*:\s*true/.test(tsconfig), 'enable noUnusedLocals + noUnusedParameters', 'warn')
check(CQ, 'lint script is a real linter (not tsc)', !!scripts.lint && !/^\s*tsc\b/.test(scripts.lint), 'make "lint" run ESLint/Oxlint; keep tsc as "typecheck"')
const ANY = /(:\s*any\b|\bas\s+any\b|<any(\[\])?>|\bany\[\]|Array<any>|Record<[^,>]+,\s*any>|Promise<any>)/g
const anyHits = []
for (const f of appCode) { const n = (stripComments(read(f)).match(ANY) ?? []).length; if (n) anyHits.push(`${f}(${n})`) }
check(CQ, 'zero `any` in app code', anyHits.length === 0, `${anyHits.length} files use any: ${list(anyHits)}`)

const FN_START = [
  /^\s*(export\s+)?(default\s+)?(async\s+)?function\b[^(]*\(/,
  /^\s*(export\s+)?(const|let|var)\s+[\w$]+\s*(:[^=]+)?=\s*(async\s*)?(\([^)]*\)|[\w$]+)\s*(:[^={]+)?=>\s*\{/,
  /^\s+(?:(?:public|private|protected|static|async|readonly)\s+)*([\w$]+)\s*\([^)]*\)\s*(?::\s*[^{]+)?\{\s*$/,
]
const CONTROL = new Set(['if', 'for', 'while', 'switch', 'catch', 'with', 'return'])
const strip = (l) => l.replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""')
const longFns = []
for (const f of appCode) {
  const lines = read(f).split('\n')
  lines.forEach((line, i) => {
    const m = FN_START.map((r) => line.match(r)).find(Boolean)
    if (!m || (m[1] && CONTROL.has(m[1]))) return
    let depth = 0, started = false
    for (let j = i; j < lines.length; j++) {
      for (const ch of strip(lines[j])) { if (ch === '{') { depth++; started = true } else if (ch === '}') depth-- }
      if (started && depth <= 0) { if (j - i + 1 > 25) longFns.push({ at: `${f}:${i + 1}`, len: j - i + 1 }); break }
    }
  })
}
longFns.sort((a, b) => b.len - a.len)
const huge = longFns.filter((x) => x.len > 40)
check(CQ, 'no function > 40 lines', huge.length === 0, `${huge.length} functions: ${list(huge.map((x) => `${x.at}=${x.len}`))}`)
check(CQ, 'functions <= 25 lines (heuristic)', longFns.length === 0, `${longFns.length} functions exceed 25 lines: ${list(longFns.map((x) => `${x.at}=${x.len}`))}`, 'warn')
const bigFiles = appCode.filter((f) => read(f).split('\n').length > 300)
check(CQ, 'no source file > 300 lines', bigFiles.length === 0, `${bigFiles.length} files: ${list(bigFiles)}`)
check(CQ, 'constants module exists', code.some((f) => /(^|\/)constants(\/index)?\.(ts|js)$/.test(f)), 'add src/lib/constants.ts', 'warn')
check(CQ, 'types module exists', code.some((f) => /(^|\/)types(\/index)?\.(ts|d\.ts)$/.test(f)), 'add src/lib/types', 'warn')

// ---- Security ----
const SEC = 'Security'
const noServerOnly = routes.filter((f) => !/['"]server-only['"]/.test(read(f)))
check(SEC, "'server-only' in every route", routes.length === 0 || noServerOnly.length === 0, `${noServerOnly.length}/${routes.length} routes lack it: ${list(noServerOnly)}`)
check(SEC, '.env.example exists', exists('.env.example'), 'add .env.example with placeholders')
check(SEC, '.env ignored by git', /^\.env/m.test(read('.gitignore')), 'add .env* to .gitignore')
const SECRET = /(AIza[0-9A-Za-z_-]{35}|sk-[A-Za-z0-9]{20,}|-----BEGIN (RSA |EC )?PRIVATE KEY-----|"private_key"\s*:\s*"-----)/
const secretHits = files.filter((f) => !/\.(png|jpg|jpeg|webp|ico|lock)$|package-lock\.json$/.test(f) && SECRET.test(read(f)))
check(SEC, 'no secrets committed', secretHits.length === 0, `possible secrets in: ${list(secretHits)}`)
const nextCfg = files.find((f) => /^next\.config\.(js|mjs|ts)$/.test(f))
const cfgText = nextCfg ? read(nextCfg) : ''
check(SEC, 'Content-Security-Policy header', /Content-Security-Policy/i.test(cfgText), 'add a CSP header in next.config')
check(SEC, 'Permissions-Policy has no wildcard', !/(camera|microphone|geolocation)\s*=\s*\*/.test(cfgText), 'use camera=(self) etc., never =*')
check(SEC, 'X-Frame-Options / frame-ancestors set', /X-Frame-Options|frame-ancestors/i.test(cfgText), 'add X-Frame-Options or frame-ancestors')

const leaks = []
for (const f of routes) {
  const t = read(f)
  for (let i = t.indexOf('NextResponse.json('); i !== -1; i = t.indexOf('NextResponse.json(', i + 1)) {
    let depth = 0, k = i + 17
    for (; k < t.length; k++) { if (t[k] === '(') depth++; else if (t[k] === ')') { if (depth === 0) break; depth-- } }
    if (/\b(err|error|e|ex)\w*\.(message|stack)\b|\berrorMsg\b|\bmessage:\s*(err|error)\b/.test(t.slice(i, k))) leaks.push(f)
  }
}
const leakFiles = [...new Set(leaks)]
check(SEC, 'responses never expose err.message/stack', leakFiles.length === 0, `${leakFiles.length} routes leak error text: ${list(leakFiles)}`)
const bodyId = routes.filter((f) => /\bbody\.(actorRole|actorName|userId|role|ownerId)\b|const\s*\{[^}]*\b(actorRole|actorName|userId)\b[^}]*\}\s*=\s*(body|await\s+req\.json\(\))|\b(actorRole|actorName)\b\s*=\s*body/.test(read(f)))
check(SEC, 'identity not taken from request body', bodyId.length === 0, `${bodyId.length} routes read actor identity from body: ${list(bodyId)}`)
const firstRec = routes.filter((f) => /\b\w+s\[0\]\??\.id\b/.test(read(f)))
check(SEC, 'no "first record" fallback for ownership', firstRec.length === 0, `routes fall back to items[0]: ${list(firstRec)}`, 'warn')
const noZod = routes.filter((f) => /\bexport\s+(async\s+function|const)\s+(POST|PUT|PATCH)\b|handle(POST|PUT|PATCH)\b/.test(read(f)) && !/(safeParse|\.parse\()/.test(read(f)))
check(SEC, 'Zod on every mutating route', noZod.length === 0, `no schema parse in: ${list(noZod)}`)
if (deps['firebase-admin'] || deps.firebase) check(SEC, 'firestore.rules denies client access', /allow\s+read,\s*write:\s*if\s+false/.test(read('firestore.rules')), 'add deny-all firestore.rules')

// ---- Efficiency ----
const EFF = 'Efficiency'
const aiFiles = appCode.filter((f) => /gemini|genai|generativeai|generateContent/i.test(read(f)))
check(EFF, 'AI results cached', aiFiles.length === 0 || aiFiles.some((f) => /cache/i.test(read(f))), 'cache AI results by content hash')
check(EFF, 'lazy loading for heavy UI', appCode.some((f) => /dynamic\(|React\.lazy|lazy\(/.test(read(f))), 'use next/dynamic for heavy components', 'warn')
check(EFF, 'EFFICIENCY.md exists', exists('EFFICIENCY.md'), 'document caching, bundle and query strategy')

// ---- Testing ----
const TST = 'Testing'
const cases = testCode.reduce((n, f) => n + (read(f).match(/\b(it|test)\(/g) ?? []).length, 0)
check(TST, 'at least 25 test cases', cases >= 25, `only ${cases} cases found`, 'warn')
const TAUT = /expect\(\s*-?[\d.]+\s*\)\s*\.\s*(toBe|toEqual|toBeGreaterThan(OrEqual)?|toBeLessThan(OrEqual)?)\(/
const tautFiles = testCode.filter((f) => TAUT.test(read(f)))
check(TST, 'no tautological tests (expect(literal)...)', tautFiles.length === 0, `assertions on literals in: ${list(tautFiles)}`)
const axeDep = Object.keys(deps).some((d) => /axe/.test(d))
const axeUsed = testCode.some((f) => /axe/i.test(read(f)) && /(AxeBuilder|toHaveNoViolations|axe\()/.test(read(f)))
check(TST, 'real axe accessibility test', axeDep && axeUsed, 'add @axe-core/playwright or vitest-axe and assert zero violations')
check(TST, 'E2E config present', files.some((f) => /^playwright\.config\./.test(f) || /^cypress\.config\./.test(f)), 'add Playwright with happy + failure paths', 'warn')
const ci = files.filter((f) => /^\.github\/workflows\/.*\.ya?ml$/.test(f)).map(read).join('\n')
check(TST, 'CI runs lint + test + build', /lint/.test(ci) && /test/.test(ci) && /build/.test(ci), 'add .github/workflows with lint, test, build')
check(TST, 'TESTING.md exists', exists('TESTING.md'), 'document commands and coverage limits')

// ---- Accessibility ----
const A11Y = 'Accessibility'
const layout = files.find((f) => /(^|\/)app\/layout\.(tsx|jsx)$/.test(f))
const lt = layout ? read(layout) : ''
check(A11Y, 'layout: html lang', /<html[^>]*\blang=/.test(lt), 'set <html lang="en">')
check(A11Y, 'layout: skip-to-content link', /#main-content|skip to/i.test(lt), 'add skip link as first element')
check(A11Y, 'layout/page: <main> landmark', /<main\b/.test(lt) || appCode.some((f) => /<main\b/.test(read(f))), 'add <main id="main-content">')
const uiText = appCode.filter((f) => /\.(tsx|jsx)$/.test(f)).map(read).join('\n')
check(A11Y, 'aria-live regions', /aria-live=/.test(uiText), 'add aria-live to dynamic/AI output')
check(A11Y, 'role="alert" on errors', /role=["']alert["']/.test(uiText), 'add role="alert" to errors')
check(A11Y, 'role="status" on loading', /role=["']status["']/.test(uiText), 'add role="status" to loading states')
const noAlt = (uiText.match(/<img\b(?![^>]*\balt=)/g) ?? []).length
check(A11Y, 'every <img> has alt', noAlt === 0, `${noAlt} <img> without alt`)
const bareOutline = uiText.split('\n').filter((l) => /outline-none|outline:\s*none/.test(l) && !/focus/.test(l)).length
check(A11Y, 'no outline removal without focus style', bareOutline === 0, `${bareOutline} lines remove outline without a focus style`, 'warn')
check(A11Y, 'ACCESSIBILITY.md exists', exists('ACCESSIBILITY.md'), 'document what was implemented and audited')
const aaa = allDocsText.filter(([, t]) => /WCAG\s*2\.\d\s*AAA/i.test(t)).map(([d]) => d)
check(A11Y, 'no unsupported WCAG AAA claim', aaa.length === 0, `AAA claimed in ${list(aaa)} - claim AA unless audited`, 'warn')

// ---- Problem Alignment / docs ----
const ALN = 'Problem Alignment'
const REQUIRED = ['README.md', 'ARCHITECTURE.md', 'SECURITY.md', 'TESTING.md', 'CODE_QUALITY.md', 'EFFICIENCY.md', 'ACCESSIBILITY.md', 'API_DOCS.md']
const missingDocs = REQUIRED.filter((d) => !exists(d))
check(ALN, 'per-criterion docs present', missingDocs.length === 0, `missing: ${missingDocs.join(', ')}`)
check(ALN, 'traceability matrix (REQUIREMENTS/PROBLEM_ALIGNMENT)', exists('REQUIREMENTS.md') || exists('PROBLEM_ALIGNMENT.md'), 'add requirement -> feature -> file -> test matrix')
const readme = read('README.md')
check(ALN, 'README has live demo URL', /https?:\/\/(?!github\.com|img\.shields\.io|shields\.io)[^\s)]+/.test(readme), 'add the deployed URL', 'warn')
const ABS = /file:\/\/|\b[A-Za-z]:\\[A-Za-z]|\]\([A-Za-z]:\/|\/Users\/[a-z]|\/home\/[a-z]/i
const absDocs = allDocsText.filter(([, t]) => ABS.test(t)).map(([d]) => d)
check(ALN, 'no absolute local paths in docs', absDocs.length === 0, `local paths in: ${list(absDocs)}`)
const major = (v) => (String(v ?? '').match(/\d+/) ?? [])[0]
const nextMajor = major(deps.next)
if (nextMajor) {
  const drift = allDocsText.filter(([, t]) => [...t.matchAll(/Next\.?js\s*v?(\d{2})\b/gi)].some((m) => m[1] !== nextMajor)).map(([d]) => d)
  check(ALN, `docs match Next.js ${nextMajor}`, drift.length === 0, `stale Next.js version in: ${list(drift)}`)
}
const nodeMajor = major(pkg.engines?.node)
if (nodeMajor) {
  const drift = allDocsText.filter(([, t]) => [...t.matchAll(/Node(?:\.js)?\s*v?(\d{2})\b/gi)].some((m) => m[1] !== nodeMajor)).map(([d]) => d)
  check(ALN, `docs match Node ${nodeMajor}`, drift.length === 0, `Node version differs in: ${list(drift)}`, 'warn')
}
const usesToken = appCode.some((f) => /verifyIdToken/.test(read(f)))
const stalePin = allDocsText.filter(([, t]) => /passcode|\bPIN\b/i.test(t)).map(([d]) => d)
if (usesToken) check(ALN, 'docs do not describe a retired PIN/passcode scheme', stalePin.length === 0, `still mention passcode/PIN: ${list(stalePin)}`, 'warn')
const GSERV = [['BigQuery', /bigquery/i], ['Secret Manager', /secret-?manager/i], ['Cloud Logging', /@google-cloud\/logging/i], ['Firebase Analytics', /firebase\/analytics|getAnalytics/i]]
const everything = appCode.map(read).join('\n') + JSON.stringify(deps)
const overclaims = GSERV.filter(([n, re]) => new RegExp(n, 'i').test(readme) && !re.test(everything)).map(([n]) => n)
if (!exists('Dockerfile') && /Cloud Run/i.test(readme)) overclaims.push('Cloud Run')
check(ALN, 'README claims only Google services that are used', overclaims.length === 0, `claimed but not found in code: ${overclaims.join(', ')}`)

// ---- report ----
const icon = { pass: 'OK  ', fail: 'FAIL', warn: 'WARN' }
let fails = 0, warns = 0
for (const dim of DIMS) {
  const rows = results.filter((r) => r.dim === dim)
  const f = rows.filter((r) => r.status === 'fail').length
  const w = rows.filter((r) => r.status === 'warn').length
  fails += f; warns += w
  console.log(`\n== ${dim}  [${f ? 'FAIL' : w ? 'PASS with warnings' : 'PASS'}]`)
  for (const r of rows) console.log(`${icon[r.status]} ${r.name}${r.detail ? `\n     ${r.detail}` : ''}`)
}
console.log(`\n${STATIC ? '(static mode: lint/test/build/audit skipped)\n' : ''}Gate: ${fails} failing, ${warns} warnings.`)
console.log('Fix every failure, then clear the warnings in the Judge Pass before submitting.')
process.exit(fails ? 1 : 0)
