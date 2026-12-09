// Decides from the gate answers whether a plan needs human review.

import { GATE_CONFIDENCE_THRESHOLD, INJECTION_PROBABILITY_THRESHOLD } from '@/lib/constants'

import type { GateName, GateResult } from './bridgeSchemas'

/** Gates where a confident "no" means the input is unreliable. */
const RELIABILITY_GATES: ReadonlySet<GateName> = new Set<GateName>(['complete', 'credible', 'actionable'])
const INJECTION_GATE: GateName = 'injection'
const UNAVAILABLE_REASON = 'Confidence gates were unavailable, so nothing is released without human review.'

interface BreakerDecision {
  tripped: boolean
  reasons: string[]
}

/** Every reason one gate answer gives for human review, in a fixed order. */
function gateReasons(gate: GateResult): string[] {
  const lowConfidence = gate.confidence < GATE_CONFIDENCE_THRESHOLD
  const injection = gate.name === INJECTION_GATE && gate.probability >= INJECTION_PROBABILITY_THRESHOLD
  const unreliable = RELIABILITY_GATES.has(gate.name) && gate.probability < 1 - GATE_CONFIDENCE_THRESHOLD
  return [
    ...(lowConfidence
      ? [`Gate "${gate.name}" confidence ${gate.confidence.toFixed(2)} is below ${GATE_CONFIDENCE_THRESHOLD}.`]
      : []),
    ...(injection
      ? ['The input looks like it contains instructions aimed at an AI; it was treated as data only.']
      : []),
    ...(unreliable ? [`Gate "${gate.name}" answered no with high probability, so the result needs human review.`] : []),
  ]
}

/**
 * Confidence Circuit Breaker. Gates can only add caution: a low-confidence gate, a missing gate
 * (provider failure) or a suspected prompt injection trips the breaker, which withholds dispatch artifacts
 * and routes the plan to human review. It never lowers the deterministic emergency floor.
 */
export function evaluateBreaker(gates: readonly GateResult[], gatesAvailable: boolean): BreakerDecision {
  const reasons = [...(gatesAvailable ? [] : [UNAVAILABLE_REASON]), ...gates.flatMap(gateReasons)]
  return { tripped: reasons.length > 0, reasons }
}
