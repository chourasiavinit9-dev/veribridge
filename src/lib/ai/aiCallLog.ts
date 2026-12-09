// The one log line written for every model call.

import 'server-only'

import { logger } from '@/lib/logger'

/**
 * One log line per model call: which call, which model, how long and how many tokens.
 * Never inputs, outputs or keys.
 */
export function logAiCall(
  call: 'extract' | 'gates',
  model: string,
  startedAt: number,
  tokens: number | undefined,
): void {
  logger.info('ai_call', { call, model, ms: Date.now() - startedAt, tokens })
}
