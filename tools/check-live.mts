// Sends one input of every type the problem statement names (voice, traffic, weather, news, photo, messy medical
// history) to a deployed VeriBridge and saves what came back. The texts are the app's own example buttons.
// Needs no key: the server holds it. Usage: node tools/check-live.mts https://your-deployment [output.json]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

import { z } from 'zod'

const HTTP_OK = 200
const base = process.argv[2] ?? ''
const output = process.argv[3] ?? 'smoke-output/live-deployment.json'
if (!base.startsWith('https://')) {
  console.error('Usage: node tools/check-live.mts https://your-deployment [output.json]')
  process.exit(2)
}

const PlanReplySchema = z.object({
  plan: z.object({
    status: z.string(),
    headline: z.string(),
    actions: z.array(z.object({ label: z.string() })),
    evidence: z.array(z.object({ title: z.string(), kind: z.string(), verified: z.boolean() })),
    gates: z.array(z.unknown()),
    ledger: z.array(z.object({ stage: z.string(), ok: z.boolean(), detail: z.string() })),
    artifacts: z.record(z.string(), z.string()),
  }),
})
const ErrorReplySchema = z.object({ error: z.string() })

type Plan = z.infer<typeof PlanReplySchema>['plan']
interface CaseResult {
  name: string
  input: string
  http: number
  ms: number
  status?: string
  gates?: unknown[]
  actions?: string[]
  [field: string]: unknown
}

const sample = (name: string): string => readFileSync(`samples/${name}`).toString('base64')

interface Case {
  name: string
  /** What the saved output shows as the input: the text, or the sample file that was sent. */
  input: string
  body: Record<string, unknown>
}

const textCase = (name: string, adapter: string, text: string, place: { lat: number; lon: number } | object): Case => ({
  name,
  input: text,
  body: { adapter, text, ...place },
})

const CASES: readonly Case[] = [
  {
    name: 'voice note',
    input: 'samples/voice-note.wav',
    body: { adapter: 'clinical', audio: sample('voice-note.wav') },
  },
  textCase(
    'traffic: accident example',
    'civic',
    'Truck overturned on NH48 near Manesar toll, two bikers injured and bleeding, traffic stuck for 3 km',
    { lat: 28.354, lon: 76.937 },
  ),
  textCase(
    'weather: flood example',
    'civic',
    'Heavy rain since morning in Velachery, water entering ground floor homes, road under 2 feet of water',
    { lat: 12.979, lon: 80.22 },
  ),
  textCase(
    'news: viral forward example',
    'civic',
    'FORWARDED MANY TIMES: Dam gates will open tonight at 2am!! Whole Sector 9 will flood, ' +
      'evacuate NOW, share with everyone',
    {},
  ),
  {
    name: 'photo',
    input: 'samples/prescription.png',
    body: { adapter: 'clinical', image: sample('prescription.png') },
  },
  textCase(
    'messy medical history example',
    'clinical',
    'papa 68, BP+sugar. tabs: Ecosprin 75 daily, Brufen 400 for knee since last week, Glycomet 500 twice. ' +
      'allergic penicillin. breathless on morning walk, lives near Anand Vihar',
    { lat: 28.647, lon: 77.316 },
  ),
]

/** Keeps the parts that show what happened; signed artifacts are listed by name only. */
function summarise(plan: Plan): Omit<CaseResult, 'name' | 'input' | 'http' | 'ms'> {
  return {
    status: plan.status,
    headline: plan.headline,
    actions: plan.actions.map((action) => action.label),
    evidence: plan.evidence.map(({ title, kind, verified }) => ({ title, kind, verified })),
    gates: plan.gates,
    ledger: plan.ledger.map(({ stage, ok, detail }) => ({ stage, ok, detail })),
    artifacts: Object.keys(plan.artifacts),
  }
}

function describeReply(reply: unknown): Omit<CaseResult, 'name' | 'input' | 'http' | 'ms'> {
  const plan = PlanReplySchema.safeParse(reply)
  if (plan.success) return summarise(plan.data.plan)
  const error = ErrorReplySchema.safeParse(reply)
  return { error: error.success ? error.data.error : 'unreadable reply' }
}

async function run({ name, input, body }: Case): Promise<CaseResult> {
  const started = Date.now()
  const response = await fetch(`${base}/api/bridge/analyze`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const reply: unknown = await response.json()
  const result: CaseResult = { name, input, http: response.status, ms: Date.now() - started, ...describeReply(reply) }
  const summary = `HTTP ${result.http}, ${result.status}, ${result.ms} ms, gates ${result.gates?.length}`
  console.log(`${name}: ${summary}, actions: ${result.actions?.join(' | ')}`)
  return result
}

const health = await fetch(`${base}/api/health`)
const results: CaseResult[] = []
for (const item of CASES) results.push(await run(item))
mkdirSync('smoke-output', { recursive: true })
writeFileSync(
  output,
  `${JSON.stringify({ ranAt: new Date().toISOString(), base, health: health.status, results }, null, 2)}\n`,
)
// Non-zero when any case fell back to degraded mode, so a run during a model outage is not read as a pass.
const passed = (result: CaseResult): boolean =>
  result.http === HTTP_OK && result.status !== 'degraded' && (result.gates?.length ?? 0) > 0
process.exit(results.every(passed) ? 0 : 1)
