import 'server-only'
import { GoogleGenAI } from '@google/genai'
import { z } from 'zod'
import { logger } from '../logger'
import { modelChain, withModelFallback } from './fallback'
import { fenceUserInput, EXTRACTION_RULES } from './sanitize'
import { AiUnavailableError, type ExtractionRequest, type Extractor } from './providers'

/* Results of this call are cached by content hash (sha256) in lib/core/pipeline.ts. */

export function requireClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new AiUnavailableError('GEMINI_API_KEY is not configured')
  return new GoogleGenAI({ apiKey })
}

/** Zod is the single source of truth; Gemini receives the same schema as plain JSON Schema without the $schema marker. */
export function toResponseSchema(schema: z.ZodType): Record<string, unknown> {
  return Object.fromEntries(Object.entries(z.toJSONSchema(schema)).filter(([key]) => key !== '$schema'))
}

type Part = { text: string } | { inlineData: { mimeType: string; data: string } }

/** Fenced text first, then each photo or voice note as inline data (one multimodal call). */
function buildParts(request: ExtractionRequest): Part[] {
  return [
    { text: fenceUserInput(request.text) },
    ...request.media.map((item) => ({ inlineData: { mimeType: item.mimeType, data: item.data } })),
  ]
}

async function generate(
  client: GoogleGenAI,
  request: ExtractionRequest,
  model: string,
  signal: AbortSignal,
): Promise<string> {
  const started = Date.now()
  const response = await client.models.generateContent({
    model,
    contents: [{ role: 'user', parts: buildParts(request) }],
    config: {
      systemInstruction: `${EXTRACTION_RULES}\n${request.instructions}`,
      responseMimeType: 'application/json',
      responseJsonSchema: toResponseSchema(request.schema),
      abortSignal: signal,
    },
  })
  logger.info('ai_call', {
    call: 'extract',
    model,
    ms: Date.now() - started,
    tokens: response.usageMetadata?.totalTokenCount,
  })
  if (!response.text) throw new AiUnavailableError('empty model response')
  return response.text
}

/** One structured Gemini call per extraction in the normal case; see fallback.ts for transient failures. */
export const geminiExtractor: Extractor = {
  async extract(request: ExtractionRequest): Promise<string> {
    const client = requireClient()
    return withModelFallback(modelChain(), (model, signal) => generate(client, request, model, signal))
  },
}
