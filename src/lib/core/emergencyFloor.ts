// Merges emergency floors and holds the fixed safety actions.

import { EMERGENCY_NUMBERS } from '@/lib/constants'

import type { FloorResult } from './adapterContract'
import type { Action } from './bridgeSchemas'

/** Combines the floor on typed text with the floor on transcribed speech or photo text, without duplicate actions. */
export function mergeFloors(first: FloorResult, second: FloorResult): FloorResult {
  const seen = new Set(first.actions.map((action) => action.id))
  return {
    emergency: first.emergency || second.emergency,
    reasons: [...new Set([...first.reasons, ...second.reasons])],
    actions: [...first.actions, ...second.actions.filter((action) => !seen.has(action.id))],
  }
}

/** Shown whenever the AI could not read the input: a fixed, always-correct instruction rather than nothing. */
export const SAFETY_NET_ACTION: Action = {
  id: 'safety-net',
  kind: 'call',
  label: `If anyone is in danger, call ${EMERGENCY_NUMBERS.UNIFIED}`,
  detail: 'VeriBridge could not analyse this input right now, so it cannot rule out an emergency.',
  verified: true,
  evidenceIds: [],
}

/** Added when the circuit breaker trips: a person checks the plan before anyone acts on it or dispatches it. */
export const REVIEW_ACTION: Action = {
  id: 'review-1',
  kind: 'verify',
  label: 'Have a qualified person confirm this before acting on it',
  detail: 'Confidence was too low to release dispatch outputs automatically.',
  verified: false,
  evidenceIds: [],
}
