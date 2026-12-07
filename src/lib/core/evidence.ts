import type { Evidence } from './types'

/** Evidence that could not be checked. It is shown to the person as unverified, never as a pass. */
export function unverifiedEvidence(id: string, title: string, detail: string, source: string): Evidence {
  return { id, title, detail, source, verified: false }
}
