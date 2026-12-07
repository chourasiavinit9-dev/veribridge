// Production-build smoke test: starts `next start` on the existing build and hits the key routes.
// Run after `npm run build`. Gemini is deliberately unconfigured, so the AI-down path is what runs.
import { spawn } from 'node:child_process'

const PORT = 3300
const BASE = `http://127.0.0.1:${PORT}`
const STARTUP_MS = 30_000
const json = { 'content-type': 'application/json' }

const CHECKS = [
  [
    'home page renders',
    async () => (await fetch(BASE)).status === 200 && (await (await fetch(BASE)).text()).includes('VeriBridge'),
  ],
  ['health', async () => (await fetch(`${BASE}/api/health`)).status === 200],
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
      ).status === 400,
  ],
  [
    'wrong content type is 415',
    async () => (await fetch(`${BASE}/api/bridge/analyze`, { method: 'POST', body: 'x' })).status === 415,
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
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error('server did not start')
}

const server = spawn('npx', ['next', 'start', '-p', String(PORT), '-H', '127.0.0.1'], {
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
