// Exercises a deployed VeriBridge through its public API with synthetic inputs and saves what came back.
// Needs no key: the server holds it. Usage: node tools/check-live.mts https://your-deployment
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

import { z } from 'zod'

const HTTP_OK = 200
const base = process.argv[2] ?? ''
if (!base.startsWith('https://')) {
  console.error('Usage: node tools/check-live.mts https://your-deployment')
  process.exit(2)
}

const PlanReplySchema = z.object({
  plan: z.object({
    status: z.string(),
    headline: z.string(),
    actions: z.array(z.object({ label: z.string() })),
    evidence: z.array(z.object({ title: z.string() })),
    gates: z.array(z.unknown()),
    ledger: z.array(z.object({ stage: z.string(), ok: z.boolean(), detail: z.string() })),
    artifacts: z.record(z.string(), z.string()),
  }),
})
const ErrorReplySchema = z.object({ error: z.string() })

type Plan = z.infer<typeof PlanReplySchema>['plan']
interface CaseResult {
  name: string
  http: number
  ms: number
  status?: string
  gates?: unknown[]
  actions?: string[]
  [field: string]: unknown
}

const sample = (name: string): string => readFileSync(`samples/${name}`).toString('base64')
const CASES: ReadonlyArray<readonly [string, Record<string, unknown>]> = [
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
function summarise(plan: Plan): Omit<CaseResult, 'name' | 'http' | 'ms'> {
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

function describeReply(reply: unknown): Omit<CaseResult, 'name' | 'http' | 'ms'> {
  const plan = PlanReplySchema.safeParse(reply)
  if (plan.success) return summarise(plan.data.plan)
  const error = ErrorReplySchema.safeParse(reply)
  return { error: error.success ? error.data.error : 'unreadable reply' }
}

async function run([name, body]: readonly [string, Record<string, unknown>]): Promise<CaseResult> {
  const started = Date.now()
  const response = await fetch(`${base}/api/bridge/analyze`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const reply: unknown = await response.json()
  const result: CaseResult = { name, http: response.status, ms: Date.now() - started, ...describeReply(reply) }
  const summary = `HTTP ${result.http}, ${result.status}, ${result.ms} ms, gates ${result.gates?.length}`
  console.log(`${name}: ${summary}, actions: ${result.actions?.join(' | ')}`)
  return result
}

const health = await fetch(`${base}/api/health`)
const results: CaseResult[] = []
for (const item of CASES) results.push(await run(item))
mkdirSync('smoke-output', { recursive: true })
writeFileSync(
  'smoke-output/live-deployment.json',
  `${JSON.stringify({ ranAt: new Date().toISOString(), base, health: health.status, results }, null, 2)}\n`,
)
// Non-zero when any case fell back to degraded mode, so a run during a model outage is not read as a pass.
const passed = (result: CaseResult): boolean =>
  result.http === HTTP_OK && result.status !== 'degraded' && (result.gates?.length ?? 0) > 0
process.exit(results.every(passed) ? 0 : 1)
