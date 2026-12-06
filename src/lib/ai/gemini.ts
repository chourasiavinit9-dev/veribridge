import 'server-only'
import { GoogleGenAI } from '@google/genai'
import { z } from 'zod'
import { LIMITS, MODELS } from '../constants'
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
export function buildParts(request: ExtractionRequest): Part[] {
  return [{ text: fenceUserInput(request.text) }, ...request.media.map((item) => ({ inlineData: { mimeType: item.mimeType, data: item.data } }))]
}

/** One structured Gemini call per extraction. */
export const geminiExtractor: Extractor = {
  async extract(request: ExtractionRequest): Promise<string> {
    const response = await requireClient().models.generateContent({
      model: process.env.GEMINI_MODEL?.trim() || MODELS.EXTRACTOR_DEFAULT,
      contents: [{ role: 'user', parts: buildParts(request) }],
      config: {
        systemInstruction: `${EXTRACTION_RULES}\n${request.instructions}`,
        responseMimeType: 'application/json',
        responseJsonSchema: toResponseSchema(request.schema),
        abortSignal: AbortSignal.timeout(LIMITS.AI_TIMEOUT_MS),
      },
    })
    if (!response.text) throw new AiUnavailableError('empty model response')
    return response.text
  },
}
