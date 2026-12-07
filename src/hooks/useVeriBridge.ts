'use client'
import { useCallback, useState } from 'react'

import { type AnalyzeInput, type Plan, PlanSchema } from '@/lib/core/types'

export type BridgeState =
  { phase: 'idle' } | { phase: 'loading' } | { phase: 'error'; message: string } | { phase: 'done'; plan: Plan }

const ERROR_MESSAGES: Record<number, string> = {
  400:
    'Please check the input and try again. Photos must be JPEG, PNG or WebP and voice notes ' +
    'OGG, MP3, WAV, AAC or FLAC.',
  413: 'That input is too large. Keep each file under 4 MB.',
  415: 'The request format was not accepted. Please reload the page.',
  429: 'Too many requests. Please wait a minute.',
}
const GENERIC_ERROR = 'Something went wrong. If this is an emergency, call 112.'

/**
 * The only client-side contract with the backend (see UI_CONTRACT.md). A replacement UI can reuse this hook as-is:
 * it posts to /api/bridge/analyze and validates the response with the shared PlanSchema.
 */
export function useVeriBridge(): { state: BridgeState; submit: (request: AnalyzeInput) => Promise<void> } {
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
      const parsed = PlanSchema.safeParse(((await response.json()) as { plan: unknown }).plan)
      setState(parsed.success ? { phase: 'done', plan: parsed.data } : { phase: 'error', message: GENERIC_ERROR })
    } catch {
      setState({ phase: 'error', message: GENERIC_ERROR })
    }
  }, [])

  return { state, submit }
}
