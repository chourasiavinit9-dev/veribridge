import { GATE_CONFIDENCE_THRESHOLD, INJECTION_PROBABILITY_THRESHOLD } from '../constants'
import type { GateResult } from './types'

/** Gates where a confident "no" means the input is unreliable (complete, credible, actionable). */
const POSITIVE_GATES: ReadonlySet<string> = new Set(['complete', 'credible', 'actionable'])

interface BreakerDecision {
  tripped: boolean
  reasons: string[]
}

/**
 * Confidence Circuit Breaker. Gates can only add caution: a low-confidence gate, a missing gate
 * (provider failure) or a suspected prompt injection trips the breaker, which withholds dispatch artifacts
 * and routes the plan to human review. It never lowers the deterministic emergency floor.
 */
export function evaluateBreaker(gates: readonly GateResult[], gatesAvailable: boolean): BreakerDecision {
  const reasons: string[] = []
  if (!gatesAvailable) reasons.push('Confidence gates were unavailable, so nothing is released without human review.')
  for (const gate of gates) {
    if (gate.confidence < GATE_CONFIDENCE_THRESHOLD) {
      reasons.push(
        `Gate "${gate.name}" confidence ${gate.confidence.toFixed(2)} is below ${GATE_CONFIDENCE_THRESHOLD}.`,
      )
    }
    if (gate.name === 'injection' && gate.probability >= INJECTION_PROBABILITY_THRESHOLD) {
      reasons.push('The input looks like it contains instructions aimed at an AI; it was treated as data only.')
    }
    if (POSITIVE_GATES.has(gate.name) && gate.probability < 1 - GATE_CONFIDENCE_THRESHOLD) {
      reasons.push(`Gate "${gate.name}" answered no with high probability, so the result needs human review.`)
    }
  }
  return { tripped: reasons.length > 0, reasons }
}
