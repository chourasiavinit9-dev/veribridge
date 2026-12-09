// Interfaces for the model and public-data providers, so tests can replace them.

import type { z } from 'zod'

import type { GateName } from '@/lib/core/bridgeSchemas'
import type { Media } from '@/lib/core/mediaValidation'

/** Provider seams. Production uses Gemini; tests inject deterministic fakes. */

export class AiUnavailableError extends Error {}

export interface ExtractionRequest {
  /** Sanitised user text. */
  text: string
  /** Adapter-specific instructions appended to the shared safety rules. */
  instructions: string
  /** Photos and voice notes sent to Gemini alongside the text. */
  media: readonly Media[]
  /** Zod schema that is also sent to Gemini as JSON Schema and used to validate the answer. */
  schema: z.ZodType
}

export interface Extractor {
  /** Returns raw model JSON text; the caller validates it with the schema. */
  extract(request: ExtractionRequest): Promise<string>
}

export interface GateQuestion {
  name: GateName
  instructions: string
  trueDescription: string
  falseDescription: string
}

export interface GateAnswer {
  name: GateName
  /** Calibrated P(true) in [0.01, 0.99]. */
  probability: number
  /** Closed-world confidence in [0, 1]. */
  confidence: number
}

export interface Decider {
  decide(text: string, questions: readonly GateQuestion[], media: readonly Media[]): Promise<GateAnswer[]>
}

export type JsonFetcher = (url: string) => Promise<unknown>

export interface Providers {
  extractor: Extractor
  decider: Decider
  fetchJson: JsonFetcher
  now: () => Date
}
