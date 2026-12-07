import type { GateAnswer, Providers } from '../ai/providers'
import { sanitizePromptInput } from '../ai/sanitize'
import { DISCLAIMER, LIMITS } from '../constants'
import { logger } from '../logger'
import type { AdapterDefinition, AdapterManifest, Extraction, FloorResult, PlanDraft } from './adapter'
import { evaluateBreaker } from './breaker'
import { mergeFloors, REVIEW_ACTION, SAFETY_NET_ACTION } from './floor'
import { Ledger } from './ledger'
import { describeMedia, type Media } from './media'
import { ModelCalls, type ModelOutcome } from './models'
import type { Action, AnalyzeRequest, Evidence, GateResult, Plan } from './types'

interface PlanStage<TExtract extends Extraction> {
  request: AnalyzeRequest
  text: string
  floor: FloorResult
  extract: TExtract
  gates: GateAnswer[] | undefined
}

/** What an adapter returns for one request: its evidence and its draft plan. */
interface BuiltPlan {
  evidence: Evidence[]
  draft: PlanDraft
}

function floorDetail(floor: FloorResult): string {
  return floor.emergency ? `Emergency rules fired: ${floor.reasons.join('; ')}` : 'No emergency rule fired.'
}

function toGateResults(answers: GateAnswer[] | undefined): GateResult[] {
  return (answers ?? []).map(({ name, probability, confidence }) => ({ name, probability, confidence }))
}

/** Emergency floor actions always come first; when the breaker trips a human-review step follows them. */
function orderActions(floor: FloorResult, planned: Action[], tripped: boolean): Action[] {
  return [...floor.actions, ...(tripped ? [REVIEW_ACTION] : []), ...planned]
}

interface AssembledParts {
  adapterId: Plan['adapter']
  floor: FloorResult
  built: BuiltPlan
  gates: GateResult[]
  actions: Action[]
  tripped: boolean
}

function planStatus(floor: FloorResult, tripped: boolean): Plan['status'] {
  if (floor.emergency) return 'emergency'
  return tripped ? 'review' : 'act'
}

function assemblePlan(parts: AssembledParts, ledger: Ledger): Plan {
  const { adapterId, floor, built, gates, actions, tripped } = parts
  return {
    adapter: adapterId,
    status: planStatus(floor, tripped),
    headline: floor.emergency ? `Emergency signs detected. ${built.draft.headline}` : built.draft.headline,
    actions,
    evidence: built.evidence,
    gates,
    ledger: ledger.snapshot(),
    artifacts: tripped ? {} : built.draft.artifacts,
    disclaimer: DISCLAIMER,
  }
}

/**
 * Four stages: sanitise + deterministic floor -> parallel extraction and gates (text, photo, voice)
 * -> deterministic verification -> circuit breaker and plan.
 */
export class Pipeline {
  private readonly models: ModelCalls

  constructor(private readonly providers: Providers) {
    this.models = new ModelCalls(providers)
  }

  /** Opens the adapter's typed definition, so every stage below is checked against its extraction type. */
  run(adapter: AdapterManifest, request: AnalyzeRequest): Promise<Plan> {
    return adapter.withDefinition((definition) => this.runTyped(definition, request))
  }

  private async runTyped<TExtract extends Extraction>(
    adapter: AdapterDefinition<TExtract>,
    request: AnalyzeRequest,
  ): Promise<Plan> {
    const ledger = new Ledger()
    const text = sanitizePromptInput(request.text, LIMITS.TEXT_CHARS)
    const media: Media[] = [request.image, request.audio].filter((item): item is Media => item !== undefined)
    const floor = adapter.floor(text)
    ledger.record('input', 'system', true, `Received ${describeMedia(media, text.length > 0)}.`)
    ledger.record('floor', 'rule', true, floorDetail(floor))
    const outcome: ModelOutcome<TExtract> = await this.models.run(adapter, text, media, ledger)
    const { extract, gates } = outcome
    if (extract === undefined) return this.degradedPlan(adapter.id, floor, ledger)
    try {
      const mergedFloor = this.mediaFloor(adapter, floor, extract, ledger)
      return await this.buildPlan(adapter, { request, text, floor: mergedFloor, extract, gates }, ledger)
    } catch (error) {
      logger.error('plan_build_failed', { adapter: adapter.id, error })
      return this.degradedPlan(adapter.id, floor, ledger)
    }
  }

  /** Re-runs the deterministic rules on what Gemini transcribed from a voice note or read in a photo. */
  private mediaFloor<TExtract extends Extraction>(
    adapter: AdapterDefinition<TExtract>,
    floor: FloorResult,
    extract: TExtract,
    ledger: Ledger,
  ): FloorResult {
    const mediaText = sanitizePromptInput(extract.mediaText, LIMITS.TEXT_CHARS)
    if (mediaText.length === 0) return floor
    const fromMedia = adapter.floor(mediaText)
    ledger.record('floor-media', 'rule', true, `On transcribed or photographed text: ${floorDetail(fromMedia)}`)
    return mergeFloors(floor, fromMedia)
  }

  private async buildPlan<TExtract extends Extraction>(
    adapter: AdapterDefinition<TExtract>,
    stage: PlanStage<TExtract>,
    ledger: Ledger,
  ): Promise<Plan> {
    const gates = toGateResults(stage.gates)
    const breaker = evaluateBreaker(gates, stage.gates !== undefined)
    for (const reason of breaker.reasons) ledger.record('breaker', 'gate', false, reason)
    const built = await this.verifyAndDraft(adapter, stage, gates)
    for (const item of built.evidence) ledger.record('verify', 'lookup', item.verified, `${item.title}: ${item.source}`)
    const actions = orderActions(stage.floor, built.draft.actions, breaker.tripped)
    const artifactNote = breaker.tripped ? 'withheld' : 'released'
    ledger.record('plan', 'system', true, `${actions.length} actions, artifacts ${artifactNote}.`)
    const parts = { adapterId: adapter.id, floor: stage.floor, built, gates, actions, tripped: breaker.tripped }
    return assemblePlan(parts, ledger)
  }

  private async verifyAndDraft<TExtract extends Extraction>(
    adapter: AdapterDefinition<TExtract>,
    stage: PlanStage<TExtract>,
    gates: GateResult[],
  ): Promise<BuiltPlan> {
    const place = { lat: stage.request.lat, lon: stage.request.lon }
    const evidence = await adapter.verify(stage.extract, { providers: this.providers, ...place })
    const now = this.providers.now()
    const draft = await adapter.plan({ text: stage.text, extract: stage.extract, evidence, gates, now, ...place })
    return { evidence, draft }
  }

  /**
   * AI extraction failed: only what the deterministic floor can stand behind, plus the fixed safety net. Nothing is
   * invented.
   */
  private degradedPlan(adapterId: Plan['adapter'], floor: FloorResult, ledger: Ledger): Plan {
    ledger.record('plan', 'system', false, 'Degraded mode: extraction unavailable, only deterministic rules applied.')
    return {
      adapter: adapterId,
      status: floor.emergency ? 'emergency' : 'degraded',
      headline: floor.emergency
        ? 'Emergency signs detected. Act now.'
        : 'The AI service is unavailable. Showing safety rules only.',
      actions: floor.emergency ? floor.actions : [SAFETY_NET_ACTION],
      evidence: [],
      gates: [],
      ledger: ledger.snapshot(),
      artifacts: {},
      disclaimer: DISCLAIMER,
    }
  }
}
