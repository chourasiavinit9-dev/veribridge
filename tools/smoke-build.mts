// Production-build smoke test: starts `next start` on the existing build and hits the key routes.
// Run after `npm run build`. Gemini is deliberately unconfigured, so the AI-down path is what runs.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { gzipSync } from 'node:zlib'

/** The Next.js command-line entry, run with this Node so nothing on PATH is involved. */
const NEXT_BIN = createRequire(import.meta.url).resolve('next/dist/bin/next')

const PORT = 3300
const BASE = `http://127.0.0.1:${PORT}`
const STARTUP_MS = 30_000
const POLL_MS = 250
const HTTP_STATUS = { OK: 200, BAD_REQUEST: 400, UNSUPPORTED_MEDIA_TYPE: 415 }
const json = { 'content-type': 'application/json' }
/** First-load budget for the home page, gzip level 9: about 5% above the 208.3 KB measured on 8 December 2026. */
const BUDGET_KB = { js: 220, css: 5 }
const KIBIBYTE = 1024
const GZIP_LEVEL = 9

/** The value of one attribute in the opening tag text, read with plain string search. */
function attribute(tag: string, name: string): string | undefined {
  const start = tag.indexOf(`${name}="`)
  if (start === -1) return undefined
  const from = start + name.length + 2
  return tag.slice(from, tag.indexOf('"', from))
}

/** The `src` or `href` of every tag of one kind in the served HTML (stylesheets only, for links). */
function assetUrls(html: string, tagName: 'script' | 'link'): string[] {
  const tags = html
    .split(`<${tagName}`)
    .slice(1)
    .map((rest) => rest.slice(0, rest.indexOf('>')))
  const wanted = tagName === 'link' ? tags.filter((tag) => tag.includes('rel="stylesheet"')) : tags
  return wanted.flatMap((tag) => attribute(tag, tagName === 'link' ? 'href' : 'src') ?? [])
}

async function gzippedKb(urls: readonly string[]): Promise<number> {
  const sizes = await Promise.all(
    urls.map(
      async (url) =>
        gzipSync(Buffer.from(await (await fetch(`${BASE}${url}`)).arrayBuffer()), { level: GZIP_LEVEL }).length,
    ),
  )
  return sizes.reduce((sum, size) => sum + size, 0) / KIBIBYTE
}

/** Gzipped size of the scripts and stylesheets the home page loads first, checked against the budget. */
async function withinBudget(): Promise<boolean> {
  const html = await (await fetch(BASE)).text()
  const js = await gzippedKb([...new Set(assetUrls(html, 'script'))])
  const css = await gzippedKb([...new Set(assetUrls(html, 'link'))])
  const report = `JS ${js.toFixed(1)} KB (budget ${BUDGET_KB.js}), CSS ${css.toFixed(1)} KB (budget ${BUDGET_KB.css})`
  console.log(`      first-load ${report}`)
  return js > 0 && js <= BUDGET_KB.js && css <= BUDGET_KB.css
}

type SmokeCheck = readonly [string, () => Promise<boolean>]

const CHECKS: readonly SmokeCheck[] = [
  [
    'home page renders',
    async () =>
      (await fetch(BASE)).status === HTTP_STATUS.OK && (await (await fetch(BASE)).text()).includes('VeriBridge'),
  ],
  ['health', async () => (await fetch(`${BASE}/api/health`)).status === HTTP_STATUS.OK],
  ['adapters listed', async () => (await (await fetch(`${BASE}/api/adapters`)).json()).adapters.length === 2],
  [
    'security headers',
    async () => {
      const headers = (await fetch(BASE)).headers
      const required = [
        'content-security-policy',
        'strict-transport-security',
        'x-frame-options',
        'permissions-policy',
        'cross-origin-opener-policy',
      ]
      return required.every((name) => headers.has(name))
    },
  ],
  [
    'validation error is 400',
    async () =>
      (
        await fetch(`${BASE}/api/bridge/analyze`, {
          method: 'POST',
          headers: json,
          body: '{"adapter":"clinical","text":""}',
        })
      ).status === HTTP_STATUS.BAD_REQUEST,
  ],
  [
    'wrong content type is 415',
    async () =>
      (await fetch(`${BASE}/api/bridge/analyze`, { method: 'POST', body: 'x' })).status ===
      HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE,
  ],
  ['first-load JS and CSS within budget', withinBudget],
  [
    'emergency floor works with AI down',
    async () => {
      const body = JSON.stringify({ adapter: 'clinical', text: 'My father has chest pain and is sweating' })
      const { plan } = await (await fetch(`${BASE}/api/bridge/analyze`, { method: 'POST', headers: json, body })).json()
      return plan.status === 'emergency' && plan.actions[0].label === 'Call 112 now'
    },
  ],
]

async function waitForServer() {
  const deadline = Date.now() + STARTUP_MS
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`${BASE}/api/health`)).ok) return
    } catch {
      /* not listening yet */
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS))
  }
  throw new Error('server did not start')
}

const server = spawn(process.execPath, [NEXT_BIN, 'start', '-p', String(PORT), '-H', '127.0.0.1'], {
  env: { ...process.env, GEMINI_API_KEY: '' },
  stdio: 'ignore',
})
let failed = 0
try {
  await waitForServer()
  for (const [name, run] of CHECKS) {
    const ok = await run().catch(() => false)
    if (!ok) failed += 1
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`)
  }
} finally {
  server.kill()
}
console.log(failed === 0 ? `All ${CHECKS.length} build smoke checks passed.` : `${failed} build smoke check(s) failed.`)
process.exit(failed === 0 ? 0 : 1)
