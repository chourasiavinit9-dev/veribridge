import type { Action, Evidence } from '../../core/types'

/** Hold a forward: "do not forward" when a fact-check rates it false, otherwise "wait for an official source". */
export function holdAction(evidence: readonly Evidence[], refuted: boolean): Action {
  return {
    id: 'act-hold',
    kind: refuted ? 'avoid' : 'verify',
    label: refuted ? 'Do not forward this message' : 'Do not forward until an official source confirms it',
    detail: 'Check PIB Fact Check or your state disaster management authority before sharing.',
    verified: refuted,
    evidenceIds: evidence.filter((item) => item.kind === 'fact-check').map((item) => item.id),
  }
}

/** Pass the prepared draft to the right authority; VeriBridge never sends it. */
export function reportAction(evidence: readonly Evidence[], hazard: boolean): Action {
  return {
    id: 'act-report',
    kind: 'report',
    label: hazard
      ? 'Pass the prepared CAP alert to your district disaster management authority'
      : 'File the prepared Open311 request with your city',
    detail: 'VeriBridge prepares this draft but does not send it. A person or authority must review and submit it.',
    verified: true,
    evidenceIds: evidence.map((item) => item.id),
  }
}
