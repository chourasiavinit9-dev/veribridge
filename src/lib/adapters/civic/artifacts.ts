import type { PlanInput } from '../../core/adapter'
import type { Artifacts } from '../../core/types'
import { buildCapXml, buildOpen311 } from './dispatch'
import type { CivicExtract } from './schema'

/** Hazards get a CAP alert draft for the disaster authority; everything else gets an Open311 service request draft. */
const HAZARD_KINDS: ReadonlySet<CivicExtract['incidentKind']> = new Set([
  'flood',
  'fire',
  'earthquake',
  'accident',
  'heat',
])

export const isHazard = (kind: CivicExtract['incidentKind']): boolean => HAZARD_KINDS.has(kind)

/** A CAP 1.2 alert draft for hazards, an Open311 service request draft for everything else. Nothing is sent. */
export function incidentArtifacts(
  input: PlanInput<CivicExtract>,
): Pick<Artifacts, 'capXml'> | Pick<Artifacts, 'open311'> {
  if (!isHazard(input.extract.incidentKind)) return { open311: buildOpen311(input.extract, input.lat, input.lon) }
  const corroborated = input.evidence.some((item) => item.verified && item.corroborates === true)
  return { capXml: buildCapXml(input.extract, input.now, corroborated) }
}
