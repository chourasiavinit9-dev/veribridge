// Exercises a deployed VeriBridge through its public API with synthetic inputs and saves what came back.
// Needs no key: the server holds it. Usage: node scripts/check-live.mjs https://your-deployment
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const HTTP_OK = 200
const base = process.argv[2]
if (!base?.startsWith('https://')) {
  console.error('Usage: node scripts/check-live.mjs https://your-deployment')
  process.exit(2)
}

const sample = (name) => readFileSync(`samples/${name}`).toString('base64')
const CASES = [
  [
    'traffic accident example',
    {
      adapter: 'civic',
      text: 'Truck overturned on NH48 near Manesar toll, two bikers injured and bleeding, traffic stuck for 3 km',
      lat: 28.354,
      lon: 76.937,
    },
  ],
  ['medicine text', { adapter: 'clinical', text: 'Mom, 72, takes Ecosprin and Coumadin daily. She has asthma.' }],
  ['photo only', { adapter: 'clinical', image: sample('prescription.png') }],
  ['voice only', { adapter: 'clinical', audio: sample('voice-note.wav') }],
]

/** Keeps the parts that show what happened; signed artifacts are listed by name only. */
function summarise(plan) {
  return {
    status: plan.status,
    headline: plan.headline,
    actions: plan.actions.map((action) => action.label),
    evidence: plan.evidence.map((item) => item.title),
    gates: plan.gates,
    ledger: plan.ledger.map(({ stage, ok, detail }) => ({ stage, ok, detail })),
    artifacts: Object.keys(plan.artifacts),
  }
}

async function run([name, body]) {
  const started = Date.now()
  const response = await fetch(`${base}/api/bridge/analyze`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const json = await response.json()
  const result = {
    name,
    http: response.status,
    ms: Date.now() - started,
    ...(json.plan ? summarise(json.plan) : { error: json.error }),
  }
  const summary = `HTTP ${result.http}, ${result.status}, ${result.ms} ms, gates ${result.gates?.length}`
  console.log(`${name}: ${summary}, actions: ${result.actions?.join(' | ')}`)
  return result
}

const health = await fetch(`${base}/api/health`)
const results = []
for (const item of CASES) results.push(await run(item))
mkdirSync('smoke-output', { recursive: true })
writeFileSync(
  'smoke-output/live-deployment.json',
  `${JSON.stringify({ ranAt: new Date().toISOString(), base, health: health.status, results }, null, 2)}\n`,
)
// Non-zero when any case fell back to degraded mode, so a run during a model outage is not read as a pass.
process.exit(
  results.every((result) => result.http === HTTP_OK && result.status !== 'degraded' && result.gates.length > 0) ? 0 : 1,
)
