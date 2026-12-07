import { EMERGENCY_NUMBERS } from '../../constants'
import type { Action } from '../../core/types'
import type { CivicExtract } from './schema'

/**
 * Fixed public-safety guidance per incident type (rule-based, not generated), shown next to the dispatch draft.
 * Wording follows common NDMA public advice: avoid flood water, stay hydrated in heat, keep clear of incidents.
 */
const ADVICE: Partial<Record<CivicExtract['incidentKind'], Omit<Action, 'id' | 'verified' | 'evidenceIds'>>> = {
  flood: {
    kind: 'avoid',
    label: 'Do not walk or drive through flood water',
    detail:
      'Moving water 15 cm deep can knock a person down. Move to higher ground and switch off ' +
      'electricity if water enters.',
  },
  heat: {
    kind: 'do',
    label: 'Get out of the heat and drink water',
    detail:
      'Rest in shade, drink water often, and check on elderly neighbours, children and outdoor ' +
      `workers. Confusion or fainting needs ${EMERGENCY_NUMBERS.AMBULANCE}.`,
  },
  traffic: {
    kind: 'avoid',
    label: 'Avoid the affected road and use another route',
    detail: 'Keep the road clear for ambulances. Report the location so the traffic police can respond.',
  },
  accident: {
    kind: 'avoid',
    label: 'Keep a safe distance from the accident and keep the lane clear',
    detail: 'Switch on hazard lights if you stopped, and let emergency vehicles through.',
  },
  fire: {
    kind: 'avoid',
    label: 'Move away from the fire and do not use lifts',
    detail: 'Stay low under smoke and keep the access road clear for the fire brigade.',
  },
  earthquake: {
    kind: 'do',
    label: 'Drop, cover and hold on during aftershocks',
    detail: 'Stay away from glass and damaged buildings; use stairs, not lifts.',
  },
}

export function adviceFor(kind: CivicExtract['incidentKind']): Action[] {
  const advice = ADVICE[kind]
  return advice ? [{ id: `advice-${kind}`, verified: true, evidenceIds: [], ...advice }] : []
}
