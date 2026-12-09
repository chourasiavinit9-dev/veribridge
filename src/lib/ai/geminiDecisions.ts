// Asks the Gemini Decisions API the gate questions.

import 'server-only'

import { z } from 'zod'

import { LIMITS, MODELS } from '@/lib/constants'
import type { Media } from '@/lib/core/mediaValidation'

import { logAiCall } from './aiCallLog'
import { AiUnavailableError, type Decider, type GateAnswer, type GateQuestion } from './aiProviders'
import { requireClient } from './geminiExtraction'
import { fenceUserInput } from './promptSanitizing'

/**
 * Gemini Decisions API (gemini-decision-1): closed-set yes/no questions answered with calibrated
 * probability and confidence in ONE call, no free-text generation. The SDK names the yes/no type "noul".
 * The response is parsed defensively; `npm run smoke:live` verifies it against the real service.
 */

const NoulAnswerSchema = z.object({
  type: z.literal('noul'),
  noul: z.number().min(0).max(1),
  confidence: z.number().min(0).max(1),
})

const DecisionResponseSchema = z.object({ answers: z.record(z.string(), NoulAnswerSchema) })

type QuestionBody = {
  type: 'noul'
  instructions: string
  criteria: { true_description: string; false_description: string }
}

function buildQuestions(questions: readonly GateQuestion[]): Record<string, QuestionBody> {
  return Object.fromEntries(
    questions.map((question) => [
      question.name,
      {
        type: 'noul' as const,
        instructions: question.instructions,
        criteria: { true_description: question.trueDescription, false_description: question.falseDescription },
      },
    ]),
  )
}

/** Maps the raw response to gate answers; any missing or malformed answer is a failure, never a guess. */
export function parseDecisionResponse(raw: unknown, questions: readonly GateQuestion[]): GateAnswer[] {
  const parsed = DecisionResponseSchema.safeParse(raw)
  if (!parsed.success) throw new AiUnavailableError('unexpected decisions response shape')
  return questions.map((question) => {
    const answer = parsed.data.answers[question.name]
    if (!answer) throw new AiUnavailableError(`missing answer for gate ${question.name}`)
    return { name: question.name, probability: answer.noul, confidence: answer.confidence }
  })
}

type InputBlock = { type: 'text'; text: string } | { type: Media['kind']; data: string; mime_type: string }

/** The gates see exactly what the extractor sees: fenced text plus any photo or voice note. */
function buildInput(text: string, media: readonly Media[]): InputBlock[] {
  return [
    { type: 'text', text: fenceUserInput(text) },
    ...media.map((item) => ({ type: item.kind, data: item.data, mime_type: item.mimeType })),
  ]
}

export const geminiDecider: Decider = {
  async decide(text, questions, media) {
    const model = process.env.GEMINI_DECISION_MODEL?.trim() || MODELS.DECISION_DEFAULT
    const started = Date.now()
    const response = await requireClient().decisions.create(
      {
        model,
        input: buildInput(text, media),
        questions: buildQuestions(questions),
        api_version: MODELS.DECISION_API_VERSION,
      },
      { timeout: LIMITS.AI_TIMEOUT_MS, maxRetries: 1 },
    )
    logAiCall('gates', model, started, response.usage?.total_tokens)
    return parseDecisionResponse(response, questions)
  },
}
