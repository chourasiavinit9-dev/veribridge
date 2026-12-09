// Client state for one submission to the analyze API.

'use client'
import { useCallback, useState } from 'react'

import { EMERGENCY_NUMBERS, HTTP_STATUS, LIMITS } from '@/lib/constants'
import { type AnalyzeInput, AnalyzeResponseSchema, type Plan } from '@/lib/core/bridgeSchemas'

export type BridgeState =
  { phase: 'idle' } | { phase: 'loading' } | { phase: 'error'; message: string } | { phase: 'done'; plan: Plan }

const ERROR_MESSAGES: Record<number, string> = {
  [HTTP_STATUS.BAD_REQUEST]:
    'Please check the input and try again. Photos must be JPEG, PNG or WebP and voice notes ' +
    'OGG, MP3, WAV, AAC or FLAC.',
  [HTTP_STATUS.PAYLOAD_TOO_LARGE]: `That input is too large. Keep each file under ${LIMITS.MEDIA_MB} MB.`,
  [HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE]: 'The request format was not accepted. Please reload the page.',
  [HTTP_STATUS.TOO_MANY_REQUESTS]: 'Too many requests. Please wait a minute.',
}
const GENERIC_ERROR = `Something went wrong. If this is an emergency, call ${EMERGENCY_NUMBERS.UNIFIED}.`

/**
 * The only client-side contract with the backend (see API_DOCS.md, "Replacing the UI"). A replacement UI can reuse
 * this hook as-is: it posts to /api/bridge/analyze and validates the response with the shared AnalyzeResponseSchema.
 */
export function useAnalyzeRequest(): { state: BridgeState; submit: (request: AnalyzeInput) => Promise<void> } {
  const [state, setState] = useState<BridgeState>({ phase: 'idle' })

  const submit = useCallback(async (request: AnalyzeInput) => {
    setState({ phase: 'loading' })
    try {
      const response = await fetch('/api/bridge/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      })
      if (!response.ok) {
        setState({ phase: 'error', message: ERROR_MESSAGES[response.status] ?? GENERIC_ERROR })
        return
      }
      const parsed = AnalyzeResponseSchema.safeParse(await response.json())
      setState(parsed.success ? { phase: 'done', plan: parsed.data.plan } : { phase: 'error', message: GENERIC_ERROR })
    } catch {
      setState({ phase: 'error', message: GENERIC_ERROR })
    }
  }, [])

  return { state, submit }
}
