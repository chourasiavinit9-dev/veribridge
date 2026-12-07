// Local stand-in for the Gemini API so the browser tests are offline and deterministic.
// The app reaches it through GOOGLE_GEMINI_BASE_URL (read by @google/genai). Scenarios:
//   text mentions "Coumadin": the first model answers 503 (overloaded), the fallback model answers;
//   anything else: every model answers 503, so the app must degrade honestly.
// GET /calls lists the model calls received, tagged with any "(run N)" marker in the input so parallel
// tests can pick out their own calls; GET /health is the readiness probe.
import { createServer } from 'node:http'

const STATUS = { OK: 200, NOT_FOUND: 404, OVERLOADED: 503 }
const DEFAULT_PORT = 3199
/** Gate answers the mock gives: a confident "no" for urgent and injection, a confident "yes" for the rest. */
const PROBABILITY = { NO: 0.03, YES: 0.95 }
const CONFIDENCE = 0.95
const PORT = Number(process.env.MOCK_GEMINI_PORT ?? DEFAULT_PORT)
const FALLBACK_MODEL = 'gemini-3.5-flash-lite'
const calls = []
const runTag = (body) => JSON.stringify(body).match(/\(run (\d+)\)/)?.[1] ?? null

const EXTRACT = {
  mediaText: '',
  ageYears: 72,
  symptoms: [],
  medications: [
    { name: 'Ecosprin', dose: '75 mg' },
    { name: 'Coumadin', dose: null },
  ],
  conditions: ['asthma'],
  allergies: [],
  hasRespiratoryCondition: true,
}

const answer = (name) => {
  const probability = name === 'urgent' || name === 'injection' ? PROBABILITY.NO : PROBABILITY.YES
  return { type: 'noul', noul: probability, confidence: CONFIDENCE }
}

const send = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify(body))
}
const overloaded = (res) =>
  send(res, STATUS.OVERLOADED, { error: { code: STATUS.OVERLOADED, message: 'mock overload', status: 'UNAVAILABLE' } })

function generate(res, model, body) {
  const healthy = JSON.stringify(body).includes('Coumadin') && model === FALLBACK_MODEL
  calls.push({ model, status: healthy ? STATUS.OK : STATUS.OVERLOADED, run: runTag(body) })
  if (!healthy) return overloaded(res)
  send(res, STATUS.OK, {
    candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(EXTRACT) }] } }],
    usageMetadata: { totalTokenCount: 100 },
  })
}

function decide(res, body) {
  const healthy = JSON.stringify(body.input ?? '').includes('Coumadin')
  calls.push({ model: body.model, status: healthy ? STATUS.OK : STATUS.OVERLOADED, run: runTag(body) })
  if (!healthy) return overloaded(res)
  send(res, STATUS.OK, {
    answers: Object.fromEntries(Object.keys(body.questions ?? {}).map((name) => [name, answer(name)])),
    usage: { total_tokens: 100 },
  })
}

createServer((req, res) => {
  let raw = ''
  req.on('data', (chunk) => (raw += chunk))
  req.on('end', () => {
    const url = req.url ?? ''
    if (url === '/health') return send(res, STATUS.OK, { ok: true })
    if (url === '/calls') return send(res, STATUS.OK, { calls })
    const body = raw ? JSON.parse(raw) : {}
    const model = url.match(/models\/([^:]+):generateContent/)?.[1]
    if (model) return generate(res, model, body)
    if (url.includes('/decisions')) return decide(res, body)
    send(res, STATUS.NOT_FOUND, { error: { code: STATUS.NOT_FOUND, message: `mock has no route for ${url}` } })
  })
}).listen(PORT, '127.0.0.1')
