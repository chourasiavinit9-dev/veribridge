// Zod schemas and types shared by the API, the pipeline and the UI.

import './zodJitlessSetup'

import { z } from 'zod'

import {
  ACTION_KINDS,
  ADAPTER_IDS,
  COORDINATES,
  EVIDENCE_KINDS,
  GATE_NAMES,
  LEDGER_SOURCES,
  LIMITS,
  PLAN_STATUSES,
} from '@/lib/constants'

import { mediaSchema } from './mediaValidation'

/** Domain-named schemas shared by every adapter and by the API. */

const AdapterIdSchema = z.enum(ADAPTER_IDS)

/** A signed handoff packet and the public key that should have signed it. */
export const VerifyRequestSchema = z.object({
  packet: z.string().min(1).max(LIMITS.PACKET_CHARS),
  publicKey: z.string().min(1).max(LIMITS.PUBLIC_KEY_CHARS),
})

/** Text, a photo, a voice note, or any mix. At least one of them is required. */
export const AnalyzeRequestSchema = z
  .object({
    adapter: AdapterIdSchema,
    text: z.string().trim().max(LIMITS.TEXT_CHARS).default(''),
    image: mediaSchema('image').optional(),
    audio: mediaSchema('audio').optional(),
    lat: z.number().min(COORDINATES.LAT_MIN).max(COORDINATES.LAT_MAX).optional(),
    lon: z.number().min(COORDINATES.LON_MIN).max(COORDINATES.LON_MAX).optional(),
  })
  .refine((request) => request.text.length > 0 || request.image !== undefined || request.audio !== undefined, {
    message: 'Provide text, a photo or a voice note',
    path: ['text'],
  })

const LedgerEntrySchema = z.object({
  index: z.number().int().nonnegative(),
  stage: z.string(),
  source: z.enum(LEDGER_SOURCES),
  ok: z.boolean(),
  detail: z.string(),
  hash: z.string(),
})

const ActionSchema = z.object({
  id: z.string(),
  kind: z.enum(ACTION_KINDS),
  label: z.string(),
  detail: z.string(),
  verified: z.boolean(),
  evidenceIds: z.array(z.string()),
})

const EvidenceSchema = z.object({
  id: z.string(),
  kind: z.enum(EVIDENCE_KINDS),
  title: z.string(),
  detail: z.string(),
  source: z.string(),
  verified: z.boolean(),
  value: z.number().optional(),
  /** True when an independent source supports the reported event (raises CAP certainty). */
  corroborates: z.boolean().optional(),
  /** Present only when a published fact-check rates the claim false or misleading. */
  refutes: z.literal(true).optional(),
})

const GateResultSchema = z.object({
  name: z.enum(GATE_NAMES),
  probability: z.number().min(0).max(1),
  confidence: z.number().min(0).max(1),
})

/** Ready-to-use outputs. Each is present only when an adapter produced it and the circuit breaker released it. */
const ArtifactsSchema = z.object({
  packet: z.string().optional(),
  publicKey: z.string().optional(),
  keyId: z.string().optional(),
  qrSvg: z.string().optional(),
  capXml: z.string().optional(),
  open311: z.string().optional(),
})

export const PlanSchema = z.object({
  adapter: AdapterIdSchema,
  status: z.enum(PLAN_STATUSES),
  headline: z.string(),
  actions: z.array(ActionSchema),
  evidence: z.array(EvidenceSchema),
  gates: z.array(GateResultSchema),
  ledger: z.array(LedgerEntrySchema),
  artifacts: ArtifactsSchema,
  disclaimer: z.string(),
})

/** What a client reads from POST /api/bridge/analyze: the plan, checked again on arrival. */
export const AnalyzeResponseSchema = z.object({ plan: PlanSchema })

export type AdapterId = z.infer<typeof AdapterIdSchema>
/** Parsed request (media decoded and typed). */
export type AnalyzeRequest = z.output<typeof AnalyzeRequestSchema>
/** What a client sends: attachments are plain base64 strings. */
export type AnalyzeInput = z.input<typeof AnalyzeRequestSchema>
export type VerifyRequest = z.infer<typeof VerifyRequestSchema>
export type LedgerEntry = z.infer<typeof LedgerEntrySchema>
export type Action = z.infer<typeof ActionSchema>
export type Evidence = z.infer<typeof EvidenceSchema>
export type Artifacts = z.infer<typeof ArtifactsSchema>
export type EvidenceKind = Evidence['kind']
export type GateName = (typeof GATE_NAMES)[number]
export type GateResult = z.infer<typeof GateResultSchema>
export type Plan = z.infer<typeof PlanSchema>
