// Runs the shared pipeline with the live providers and checks handoff packets.

import 'server-only'

import type { Providers } from '@/lib/ai/aiProviders'
import { geminiDecider } from '@/lib/ai/geminiDecisions'
import { geminiExtractor } from '@/lib/ai/geminiExtraction'
import { fetchJson } from '@/lib/ai/publicDataLookup'

import { getAdapter } from './adapterRegistry'
import { Pipeline } from './analysisPipeline'
import type { AnalyzeRequest, Plan, VerifyRequest } from './bridgeSchemas'
import { verifyPacket } from './signedPacket'

const liveProviders: Providers = {
  extractor: geminiExtractor,
  decider: geminiDecider,
  fetchJson,
  now: () => new Date(),
}

/** One pipeline per server instance so its content-hash caches are shared across requests. */
const sharedPipeline = new Pipeline(liveProviders)

export function analyze(request: AnalyzeRequest, pipeline: Pipeline = sharedPipeline): Promise<Plan> {
  return pipeline.run(getAdapter(request.adapter), request)
}

interface VerifyResult {
  valid: boolean
  issuedAt: string | null
  keyId: string | null
}

/** Clinician-side check of a handoff packet: validity metadata only, never the packet's contents. */
export function verifyHandoff(request: VerifyRequest): VerifyResult {
  const payload = verifyPacket(request.packet, request.publicKey)
  return { valid: payload !== undefined, issuedAt: payload?.iat ?? null, keyId: payload?.kid ?? null }
}
