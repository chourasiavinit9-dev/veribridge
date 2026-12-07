import type { Action, Evidence } from '../../core/types'
import { flaggedInteractions } from './evidence'
import type { ClinicalExtract } from './schema'

/** CPCB "Poor" starts at an index of 201: from there the plan adds an air-quality action. */
const AQI_ELEVATED_FROM = 201

const SHARE_ACTION: Action = {
  id: 'act-share',
  kind: 'share',
  label: 'Show the signed summary to your clinician',
  detail: 'The QR packet works offline and shows if it was altered.',
  verified: true,
  evidenceIds: [],
}

function interactionActions(extract: ClinicalExtract): Action[] {
  return flaggedInteractions(extract).map(({ evidenceId, interaction }) => ({
    id: `act-${evidenceId}`,
    kind: 'avoid',
    label: `Do not combine ${interaction.drugs.join(' + ')} until a pharmacist or doctor confirms`,
    detail: interaction.note,
    verified: true,
    evidenceIds: [evidenceId],
  }))
}

function airActions(extract: ClinicalExtract, evidence: readonly Evidence[]): Action[] {
  const aqi = evidence.find((item) => item.kind === 'air-quality' && item.verified)
  if (!aqi || (aqi.value ?? 0) < AQI_ELEVATED_FROM) return []
  const detail = extract.hasRespiratoryCondition
    ? 'You have a respiratory condition: stay indoors, keep your reliever inhaler close, and avoid exertion.'
    : 'Limit outdoor exertion and consider a well-fitted mask outdoors.'
  return [
    {
      id: 'act-aqi',
      kind: 'do',
      label: 'Air quality is poor where you are',
      detail,
      verified: true,
      evidenceIds: ['aqi'],
    },
  ]
}

/** Interaction warnings first, then air quality, then the handoff. */
export function clinicalActions(extract: ClinicalExtract, evidence: readonly Evidence[]): Action[] {
  return [...interactionActions(extract), ...airActions(extract, evidence), SHARE_ACTION]
}
