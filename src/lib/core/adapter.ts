import type { z } from 'zod'

import type { GateQuestion, Providers } from '../ai/providers'
import type { Action, AdapterId, Evidence, GateResult } from './types'

/** Deterministic, rule-based emergency check. It runs before any AI and can never be downgraded by one. */
export interface FloorResult {
  emergency: boolean
  reasons: string[]
  actions: Action[]
}

interface Place {
  lat?: number
  lon?: number
}

export interface VerifyContext extends Place {
  providers: Providers
}

export interface PlanInput<TExtract> extends Place {
  text: string
  extract: TExtract
  evidence: Evidence[]
  gates: GateResult[]
  now: Date
}

export interface PlanDraft {
  headline: string
  actions: Action[]
  /** Dispatchable outputs (signed QR packet, CAP XML, ...). Withheld by the circuit breaker when confidence is low. */
  artifacts: Record<string, string>
}

/** What an adapter author writes. Everything domain-specific lives here; the pipeline stays generic. */
/** Every extraction schema carries `mediaText`: the voice-note transcript or text read from a photo. */
interface AdapterDefinition<TExtract extends { mediaText: string }> {
  id: AdapterId
  label: string
  description: string
  placeholder: string
  extractionSchema: z.ZodType<TExtract>
  extractionInstructions: string
  gateQuestions: readonly GateQuestion[]
  floor(text: string): FloorResult
  verify(extract: TExtract, context: VerifyContext): Promise<Evidence[]>
  plan(input: PlanInput<TExtract>): Promise<PlanDraft> | PlanDraft
}

export interface BuiltPlan {
  evidence: Evidence[]
  draft: PlanDraft
}

/** The type-erased form stored in the registry, so no `any` is needed to hold adapters of different shapes. */
export interface AdapterManifest {
  id: AdapterId
  label: string
  description: string
  placeholder: string
  extractionSchema: z.ZodType
  extractionInstructions: string
  gateQuestions: readonly GateQuestion[]
  floor(text: string): FloorResult
  mediaText(extract: unknown): string
  build(
    raw: unknown,
    context: VerifyContext,
    rest: Omit<PlanInput<unknown>, 'extract' | 'evidence'>,
  ): Promise<BuiltPlan>
}

export function defineAdapter<TExtract extends { mediaText: string }>(
  definition: AdapterDefinition<TExtract>,
): AdapterManifest {
  return {
    id: definition.id,
    label: definition.label,
    description: definition.description,
    placeholder: definition.placeholder,
    extractionSchema: definition.extractionSchema,
    extractionInstructions: definition.extractionInstructions,
    gateQuestions: definition.gateQuestions,
    floor: (text) => definition.floor(text),
    mediaText: (extract) => definition.extractionSchema.parse(extract).mediaText,
    async build(raw, context, rest) {
      const extract = definition.extractionSchema.parse(raw)
      const evidence = await definition.verify(extract, context)
      const draft = await definition.plan({ ...rest, extract, evidence })
      return { evidence, draft }
    },
  }
}
