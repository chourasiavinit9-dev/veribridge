// Tries the models in order, with one retry for temporary failures.

import 'server-only'

import { HTTP_STATUS, LIMITS, MODELS } from '@/lib/constants'
import { logger } from '@/lib/logger'

/**
 * Ordered model fallback for extraction: one call in the normal case; on a transient failure one retry after a
 * backoff, then the next model. Anything else (bad request, bad key, invalid reply) is thrown at once.
 */

const TRANSIENT_STATUSES: readonly number[] = [
  HTTP_STATUS.REQUEST_TIMEOUT,
  HTTP_STATUS.TOO_MANY_REQUESTS,
  HTTP_STATUS.INTERNAL,
  HTTP_STATUS.BAD_GATEWAY,
  HTTP_STATUS.SERVICE_UNAVAILABLE,
  HTTP_STATUS.GATEWAY_TIMEOUT,
]
const TRANSIENT_NAMES: readonly string[] = ['AbortError', 'TimeoutError']

type ModelCall<T> = (model: string, signal: AbortSignal) => Promise<T>

/**
 * GEMINI_MODEL (or the default) first, then the fallback model. If GEMINI_MODEL already is the fallback model,
 * the default is second, so there are always two different models to try.
 */
export function modelChain(configured: string | undefined = process.env.GEMINI_MODEL): string[] {
  const primary = configured?.trim() || MODELS.EXTRACTOR_DEFAULT
  const second = primary === MODELS.EXTRACTOR_FALLBACK ? MODELS.EXTRACTOR_DEFAULT : MODELS.EXTRACTOR_FALLBACK
  return [primary, second]
}

function statusOf(error: unknown): number | undefined {
  const isObject = (typeof error === 'object' || typeof error === 'function') && error !== null
  if (!isObject || !('status' in error)) return undefined
  return typeof error.status === 'number' ? error.status : undefined
}

/** HTTP statuses decide first; Node's fetch reports a dropped connection only as a TypeError named "fetch failed". */
export function isTransient(error: unknown): boolean {
  const status = statusOf(error)
  if (status !== undefined) return TRANSIENT_STATUSES.includes(status)
  if (!(error instanceof Error)) return false
  return TRANSIENT_NAMES.includes(error.name) || error.message.includes('fetch failed')
}

function backoff(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, LIMITS.AI_RETRY_BACKOFF_MS))
}

async function withOneRetry<T>(model: string, call: ModelCall<T>, deadline: AbortSignal): Promise<T> {
  const attempt = () => call(model, AbortSignal.any([deadline, AbortSignal.timeout(LIMITS.AI_TIMEOUT_MS)]))
  try {
    return await attempt()
  } catch (error) {
    if (!isTransient(error) || deadline.aborted) throw error
    await backoff()
    return attempt()
  }
}

/** Tries each model in order within one overall deadline. Failures are logged server-side only. */
export async function withModelFallback<T>(models: readonly string[], call: ModelCall<T>): Promise<T> {
  const deadline = AbortSignal.timeout(LIMITS.AI_TOTAL_TIMEOUT_MS)
  let failure: unknown = new Error('no model configured')
  for (const model of models) {
    try {
      return await withOneRetry(model, call, deadline)
    } catch (error) {
      if (!isTransient(error) || deadline.aborted) throw error
      logger.info('ai_model_failed', { model, status: statusOf(error) ?? 'network_or_timeout' })
      failure = error
    }
  }
  throw failure
}
