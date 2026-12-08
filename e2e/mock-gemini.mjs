// Local stand-in for the Gemini API so the browser tests are offline and deterministic.
// The app reaches it through GOOGLE_GEMINI_BASE_URL (read by @google/genai). Scenarios:
//   a voice note: the first model answers with a transcript that contains a red flag (chest pain);
//   text mentions "Coumadin": the first model answers 503 (overloaded), the fallback model answers;
//   text mentions "Coumadin" and "not sure": as above, but every gate answers with low confidence (review);
//   anything else: every model answers 503, so the app must degrade honestly.
// GET /calls lists the model calls received, tagged with any "(run N)" marker in the input so parallel
// tests can pick out their own calls; GET /health is the readiness probe.
import { createServer } from 'node:http'

const STATUS = { OK: 200, NOT_FOUND: 404, OVERLOADED: 503 }
const DEFAULT_PORT = 3199
/** Gate answers the mock gives: a confident "no" for urgent and injection, a confident "yes" for the rest. */
const PROBABILITY = { NO: 0.03, YES: 0.95 }
const CONFIDENCE = { HIGH: 0.95, LOW: 0.4 }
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

const VOICE_EXTRACT = {
  ...EXTRACT,
  mediaText: 'My father has chest pain and is sweating.',
  medications: [],
  conditions: [],
  hasRespiratoryCondition: false,
}

/** Which scenario a request belongs to, from what it contains (see the list at the top). */
function scenario(body) {
  const serialised = JSON.stringify(body)
  if (serialised.includes('"mimeType":"audio/') || serialised.includes('"type":"audio"')) return 'voice'
  if (!serialised.includes('Coumadin')) return 'down'
  return serialised.includes('not sure') ? 'review' : 'medicines'
}

const answer = (name, confidence) => {
  const probability = name === 'urgent' || name === 'injection' ? PROBABILITY.NO : PROBABILITY.YES
  return { type: 'noul', noul: probability, confidence }
}

const send = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify(body))
}
const overloaded = (res) =>
  send(res, STATUS.OVERLOADED, { error: { code: STATUS.OVERLOADED, message: 'mock overload', status: 'UNAVAILABLE' } })

function generate(res, model, body) {
  const kind = scenario(body)
  const healthy = kind === 'voice' || (kind !== 'down' && model === FALLBACK_MODEL)
  calls.push({ model, status: healthy ? STATUS.OK : STATUS.OVERLOADED, run: runTag(body) })
  if (!healthy) return overloaded(res)
  const extract = kind === 'voice' ? VOICE_EXTRACT : EXTRACT
  send(res, STATUS.OK, {
    candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(extract) }] } }],
    usageMetadata: { totalTokenCount: 100 },
  })
}

function decide(res, body) {
  const kind = scenario(body)
  const healthy = kind !== 'down'
  calls.push({ model: body.model, status: healthy ? STATUS.OK : STATUS.OVERLOADED, run: runTag(body) })
  if (!healthy) return overloaded(res)
  const confidence = kind === 'review' ? CONFIDENCE.LOW : CONFIDENCE.HIGH
  send(res, STATUS.OK, {
    answers: Object.fromEntries(Object.keys(body.questions ?? {}).map((name) => [name, answer(name, confidence)])),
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
