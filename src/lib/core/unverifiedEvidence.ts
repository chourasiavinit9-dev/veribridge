// Builds the evidence item for a check that could not be made.

import type { Evidence, EvidenceKind } from './bridgeSchemas'

/** Which check a piece of evidence comes from. */
export interface EvidenceOrigin {
  id: string
  kind: EvidenceKind
  source: string
}

/** Evidence that could not be checked. It is shown to the person as unverified, never as a pass. */
export function unverifiedEvidence(origin: EvidenceOrigin, title: string, detail: string): Evidence {
  return { id: origin.id, kind: origin.kind, title, detail, source: origin.source, verified: false }
}
