// The contract an adapter implements and the manifest the registry stores.

import type { z } from 'zod'

import type { GateQuestion, Providers } from '@/lib/ai/aiProviders'

import type { Action, AdapterId, Artifacts, Evidence, GateResult } from './bridgeSchemas'

/** Deterministic, rule-based emergency check. It runs before any AI and can never be downgraded by one. */
export interface FloorResult {
  emergency: boolean
  reasons: string[]
  actions: Action[]
}

/** Every extraction carries `mediaText`: the voice-note transcript or text read from a photo. */
export interface Extraction {
  mediaText: string
}

interface Place {
  lat?: number
  lon?: number
}

export interface VerifyContext extends Place {
  providers: Providers
}

export interface PlanInput<TExtract extends Extraction> extends Place {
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
  artifacts: Artifacts
}

/** What an adapter author writes. Everything domain-specific lives here; the pipeline stays generic. */
export interface AdapterDefinition<TExtract extends Extraction> {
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

/**
 * What the registry stores. The descriptive fields are public; the typed definition is handed out only through
 * `withDefinition`, so adapters with different extraction types share one list without `any` or casts.
 */
export interface AdapterManifest {
  id: AdapterId
  label: string
  description: string
  placeholder: string
  extractionSchema: z.ZodType<Extraction>
  extractionInstructions: string
  gateQuestions: readonly GateQuestion[]
  withDefinition<TResult>(
    consume: <TExtract extends Extraction>(definition: AdapterDefinition<TExtract>) => TResult,
  ): TResult
}

export function defineAdapter<TExtract extends Extraction>(definition: AdapterDefinition<TExtract>): AdapterManifest {
  return {
    id: definition.id,
    label: definition.label,
    description: definition.description,
    placeholder: definition.placeholder,
    extractionSchema: definition.extractionSchema,
    extractionInstructions: definition.extractionInstructions,
    gateQuestions: definition.gateQuestions,
    withDefinition: (consume) => consume(definition),
  }
}
