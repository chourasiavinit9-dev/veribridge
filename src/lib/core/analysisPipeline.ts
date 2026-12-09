// The pipeline that turns one request into a plan.

import type { GateAnswer, Providers } from '@/lib/ai/aiProviders'
import { sanitizePromptInput } from '@/lib/ai/promptSanitizing'
import { DISCLAIMER, LIMITS } from '@/lib/constants'
import { logger } from '@/lib/logger'

import type { AdapterDefinition, AdapterManifest, Extraction, FloorResult, PlanDraft } from './adapterContract'
import type { AnalyzeRequest, Evidence, GateResult, Plan } from './bridgeSchemas'
import { evaluateBreaker } from './circuitBreaker'
import { mergeFloors, REVIEW_ACTION, SAFETY_NET_ACTION } from './emergencyFloor'
import { chainLedger, type LedgerNote, ledgerNote } from './hashChainedLedger'
import { describeMedia, type Media } from './mediaValidation'
import { ModelCalls } from './parallelModelCalls'

/**
 * The pipeline reads top to bottom in `runTyped`: intake, model calls, media floor, confidence gates, verification
 * and plan. Each stage is a small function whose result carries the ledger notes it produced; the ledger is chained
 * once, in `withLedger`, when the plan is complete.
 */

type PlanBody = Omit<Plan, 'ledger'>

interface Intake {
  text: string
  media: Media[]
  floor: FloorResult
  notes: LedgerNote[]
}

interface MediaFloor {
  floor: FloorResult
  notes: LedgerNote[]
}

interface GateStage {
  gates: GateResult[]
  tripped: boolean
  notes: LedgerNote[]
}

interface PlanStage {
  body: PlanBody
  notes: LedgerNote[]
}

interface DraftInput<TExtract extends Extraction> {
  request: AnalyzeRequest
  text: string
  extract: TExtract
  gates: GateResult[]
}

interface Decision {
  adapterId: Plan['adapter']
  floor: FloorResult
  evidence: Evidence[]
  draft: PlanDraft
  gateStage: GateStage
}

function floorDetail(floor: FloorResult): string {
  return floor.emergency ? `Emergency rules fired: ${floor.reasons.join('; ')}` : 'No emergency rule fired.'
}

/** Sanitises the text, collects the attachments and runs the deterministic floor before any AI. */
function intake<TExtract extends Extraction>(adapter: AdapterDefinition<TExtract>, request: AnalyzeRequest): Intake {
  const text = sanitizePromptInput(request.text, LIMITS.TEXT_CHARS)
  const media = [request.image, request.audio].filter((item): item is Media => item !== undefined)
  const floor = adapter.floor(text)
  const notes = [
    ledgerNote('input', 'system', true, `Received ${describeMedia(media, text.length > 0)}.`),
    ledgerNote('floor', 'rule', true, floorDetail(floor)),
  ]
  return { text, media, floor, notes }
}

/** Re-runs the deterministic rules on what Gemini transcribed from a voice note or read in a photo. */
function mediaFloor<TExtract extends Extraction>(
  adapter: AdapterDefinition<TExtract>,
  floor: FloorResult,
  extract: TExtract,
): MediaFloor {
  const mediaText = sanitizePromptInput(extract.mediaText, LIMITS.TEXT_CHARS)
  if (mediaText.length === 0) return { floor, notes: [] }
  const fromMedia = adapter.floor(mediaText)
  const detail = `On transcribed or photographed text: ${floorDetail(fromMedia)}`
  return { floor: mergeFloors(floor, fromMedia), notes: [ledgerNote('floor-media', 'rule', true, detail)] }
}

/** Turns the Decisions answers into gate results and asks the circuit breaker whether to hold the plan. */
function gateStage(answers: GateAnswer[] | undefined): GateStage {
  const gates = (answers ?? []).map(({ name, probability, confidence }) => ({ name, probability, confidence }))
  const breaker = evaluateBreaker(gates, answers !== undefined)
  const notes = breaker.reasons.map((reason) => ledgerNote('breaker', 'gate', false, reason))
  return { gates, tripped: breaker.tripped, notes }
}

function planStatus(floor: FloorResult, tripped: boolean): Plan['status'] {
  if (floor.emergency) return 'emergency'
  return tripped ? 'review' : 'act'
}

/** Emergency actions first; a human-review step next when the breaker tripped; then the adapter's actions. */
function decidedPlan(decision: Decision): PlanStage {
  const { adapterId, floor, evidence, draft, gateStage: stage } = decision
  const actions = [...floor.actions, ...(stage.tripped ? [REVIEW_ACTION] : []), ...draft.actions]
  const artifactNote = stage.tripped ? 'withheld' : 'released'
  const notes = [
    ...evidence.map((item) => ledgerNote('verify', 'lookup', item.verified, `${item.title}: ${item.source}`)),
    ledgerNote('plan', 'system', true, `${actions.length} actions, artifacts ${artifactNote}.`),
  ]
  const headline = floor.emergency ? `Emergency signs detected. ${draft.headline}` : draft.headline
  const artifacts = stage.tripped ? {} : draft.artifacts
  const status = planStatus(floor, stage.tripped)
  const body = { adapter: adapterId, status, headline, actions, evidence, gates: stage.gates, artifacts }
  return { body: { ...body, disclaimer: DISCLAIMER }, notes }
}

/** AI extraction failed: only what the deterministic floor can stand behind, plus the fixed safety net. */
function degradedPlan(adapterId: Plan['adapter'], floor: FloorResult): PlanStage {
  const note = 'Degraded mode: extraction unavailable, only deterministic rules applied.'
  const body: PlanBody = {
    adapter: adapterId,
    status: floor.emergency ? 'emergency' : 'degraded',
    headline: floor.emergency
      ? 'Emergency signs detected. Act now.'
      : 'The AI service is unavailable. Showing safety rules only.',
    actions: floor.emergency ? floor.actions : [SAFETY_NET_ACTION],
    evidence: [],
    gates: [],
    artifacts: {},
    disclaimer: DISCLAIMER,
  }
  return { body, notes: [ledgerNote('plan', 'system', false, note)] }
}

/** The one place the ledger is written: every note of the run, chained in order. */
function withLedger(stage: PlanStage, earlier: readonly LedgerNote[]): Plan {
  const { artifacts, disclaimer, ...head } = stage.body
  return { ...head, ledger: chainLedger([...earlier, ...stage.notes]), artifacts, disclaimer }
}

export class Pipeline {
  private readonly models: ModelCalls

  constructor(private readonly providers: Providers) {
    this.models = new ModelCalls(providers)
  }

  /** Opens the adapter's typed definition, so every stage is checked against its extraction type. */
  run(adapter: AdapterManifest, request: AnalyzeRequest): Promise<Plan> {
    return adapter.withDefinition((definition) => this.runTyped(definition, request))
  }

  private async runTyped<TExtract extends Extraction>(
    adapter: AdapterDefinition<TExtract>,
    request: AnalyzeRequest,
  ): Promise<Plan> {
    const start = intake(adapter, request)
    const { text, media, floor } = start
    const models = await this.models.run(adapter, text, media)
    const notesAfterModels = [...start.notes, ...models.notes]
    if (models.extract === undefined) return withLedger(degradedPlan(adapter.id, floor), notesAfterModels)
    const merged = mediaFloor(adapter, floor, models.extract)
    const gates = gateStage(models.gates)
    const notesBeforePlan = [...notesAfterModels, ...merged.notes, ...gates.notes]
    try {
      const draftInput = { request, text, extract: models.extract, gates: gates.gates }
      const { evidence, draft } = await this.verifyAndDraft(adapter, draftInput)
      const decision = { adapterId: adapter.id, floor: merged.floor, evidence, draft, gateStage: gates }
      return withLedger(decidedPlan(decision), notesBeforePlan)
    } catch (error) {
      logger.error('plan_build_failed', { adapter: adapter.id, error })
      return withLedger(degradedPlan(adapter.id, floor), notesBeforePlan)
    }
  }

  /** The only stage with I/O after the model calls: public-data lookups, then the adapter's plan. */
  private async verifyAndDraft<TExtract extends Extraction>(
    adapter: AdapterDefinition<TExtract>,
    input: DraftInput<TExtract>,
  ): Promise<{ evidence: Evidence[]; draft: PlanDraft }> {
    const { request, text, extract, gates } = input
    const place = { lat: request.lat, lon: request.lon }
    const evidence = await adapter.verify(extract, { providers: this.providers, ...place })
    const draft = await adapter.plan({ text, extract, evidence, gates, now: this.providers.now(), ...place })
    return { evidence, draft }
  }
}
