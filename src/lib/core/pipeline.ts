import { logger } from '../logger'
import type { GateAnswer, Providers } from '../ai/providers'
import { sanitizePromptInput } from '../ai/sanitize'
import { DISCLAIMER, LIMITS } from '../constants'
import type { AdapterManifest, FloorResult } from './adapter'
import { evaluateBreaker } from './breaker'
import { mergeFloors, REVIEW_ACTION, SAFETY_NET_ACTION } from './floor'
import { Ledger } from './ledger'
import { describeMedia, type Media } from './media'
import { ModelCalls, type ModelOutcome } from './models'
import type { Action, AnalyzeRequest, GateResult, Plan } from './types'

interface PlanStage {
  request: AnalyzeRequest
  text: string
  floor: FloorResult
  outcome: ModelOutcome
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

/**
 * Four stages: sanitise + deterministic floor -> parallel extraction and gates (text, photo, voice)
 * -> deterministic verification -> circuit breaker and plan.
 */
export class Pipeline {
  private readonly models: ModelCalls

  constructor(private readonly providers: Providers) {
    this.models = new ModelCalls(providers)
  }

  async run(adapter: AdapterManifest, request: AnalyzeRequest): Promise<Plan> {
    const ledger = new Ledger()
    const text = sanitizePromptInput(request.text, LIMITS.TEXT_CHARS)
    const media: Media[] = [request.image, request.audio].filter((item): item is Media => item !== undefined)
    const floor = adapter.floor(text)
    ledger.record('input', 'system', true, `Received ${describeMedia(media, text.length > 0)}.`)
    ledger.record('floor', 'rule', true, floorDetail(floor))
    const outcome = await this.models.run(adapter, text, media, ledger)
    if (outcome.extract === undefined) return this.degradedPlan(adapter, floor, ledger)
    try {
      return await this.buildPlan(
        adapter,
        { request, text, floor: this.mediaFloor(adapter, floor, outcome.extract, ledger), outcome },
        ledger,
      )
    } catch (error) {
      logger.error('plan_build_failed', { adapter: adapter.id, error })
      return this.degradedPlan(adapter, floor, ledger)
    }
  }

  /** Re-runs the deterministic rules on what Gemini transcribed from a voice note or read in a photo. */
  private mediaFloor(adapter: AdapterManifest, floor: FloorResult, extract: unknown, ledger: Ledger): FloorResult {
    const mediaText = sanitizePromptInput(adapter.mediaText(extract), LIMITS.TEXT_CHARS)
    if (mediaText.length === 0) return floor
    const fromMedia = adapter.floor(mediaText)
    ledger.record('floor-media', 'rule', true, `On transcribed or photographed text: ${floorDetail(fromMedia)}`)
    return mergeFloors(floor, fromMedia)
  }

  private async buildPlan(adapter: AdapterManifest, stage: PlanStage, ledger: Ledger): Promise<Plan> {
    const { request, text, floor, outcome } = stage
    const gates = toGateResults(outcome.gates)
    const breaker = evaluateBreaker(gates, outcome.gates !== undefined)
    for (const reason of breaker.reasons) ledger.record('breaker', 'gate', false, reason)
    const place = { lat: request.lat, lon: request.lon }
    const built = await adapter.build(
      outcome.extract,
      { providers: this.providers, ...place },
      { text, gates, now: this.providers.now(), ...place },
    )
    for (const item of built.evidence) ledger.record('verify', 'lookup', item.verified, `${item.title}: ${item.source}`)
    const actions = orderActions(floor, built.draft.actions, breaker.tripped)
    ledger.record(
      'plan',
      'system',
      true,
      `${actions.length} actions, artifacts ${breaker.tripped ? 'withheld' : 'released'}.`,
    )
    return {
      adapter: adapter.id,
      status: floor.emergency ? 'emergency' : breaker.tripped ? 'review' : 'act',
      headline: floor.emergency ? `Emergency signs detected. ${built.draft.headline}` : built.draft.headline,
      actions,
      evidence: built.evidence,
      gates,
      ledger: ledger.snapshot(),
      artifacts: breaker.tripped ? {} : built.draft.artifacts,
      disclaimer: DISCLAIMER,
    }
  }

  /** AI extraction failed: only what the deterministic floor can stand behind, plus the fixed safety net. Nothing is invented. */
  private degradedPlan(adapter: AdapterManifest, floor: FloorResult, ledger: Ledger): Plan {
    ledger.record('plan', 'system', false, 'Degraded mode: extraction unavailable, only deterministic rules applied.')
    return {
      adapter: adapter.id,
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
