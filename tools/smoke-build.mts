// Production-build smoke test: starts `next start` on the existing build and hits the key routes.
// Run after `npm run build`. Gemini is deliberately unconfigured, so the AI-down path is what runs.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'

/** The Next.js command-line entry, run with this Node so nothing on PATH is involved. */
const NEXT_BIN = createRequire(import.meta.url).resolve('next/dist/bin/next')

const PORT = 3300
const BASE = `http://127.0.0.1:${PORT}`
const STARTUP_MS = 30_000
const POLL_MS = 250
const HTTP_STATUS = { OK: 200, BAD_REQUEST: 400, UNSUPPORTED_MEDIA_TYPE: 415 }
const json = { 'content-type': 'application/json' }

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
      return ['content-security-policy', 'strict-transport-security', 'x-frame-options', 'permissions-policy'].every(
        (name) => headers.has(name),
      )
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
