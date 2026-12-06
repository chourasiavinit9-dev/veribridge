import 'server-only'
import { geminiDecider } from '../ai/decisions'
import { geminiExtractor } from '../ai/gemini'
import { fetchJson } from '../ai/lookup'
import type { Providers } from '../ai/providers'
import { Pipeline } from './pipeline'
import { getAdapter } from './registry'
import type { AnalyzeRequest, Plan } from './types'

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
