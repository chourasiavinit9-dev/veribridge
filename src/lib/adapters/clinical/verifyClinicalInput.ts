// Collects the evidence for clinical input: interactions, then air quality.

import type { VerifyContext } from '@/lib/core/adapterContract'
import type { Evidence } from '@/lib/core/bridgeSchemas'
import { unverifiedEvidence } from '@/lib/core/unverifiedEvidence'
import type { Interaction } from '@/lib/data/drugInteractions'

import { type AqiResult, fetchAqi } from './airQualityIndex'
import type { ClinicalExtract } from './clinicalExtractSchema'
import { findInteractions } from './matchMedicineInteractions'

const INTERACTION_SOURCE = 'Curated interaction seed table (not exhaustive)'

/** One interaction found in the extracted medicines, with the evidence id its action points back to. */
interface FlaggedInteraction {
  evidenceId: string
  interaction: Interaction
}

export function flaggedInteractions(extract: ClinicalExtract): FlaggedInteraction[] {
  const names = extract.medications.map((medication) => medication.name)
  return findInteractions(names).map((interaction, index) => ({ evidenceId: `ddi-${index + 1}`, interaction }))
}

export const isInteraction = (item: Evidence): boolean => item.kind === 'interaction'

function interactionEvidence({ evidenceId, interaction }: FlaggedInteraction): Evidence {
  return {
    id: evidenceId,
    kind: 'interaction',
    title: `${interaction.drugs.join(' + ')}: ${interaction.severity}`,
    detail: interaction.note,
    source: INTERACTION_SOURCE,
    verified: true,
  }
}

function airQualityEvidence(aqi: AqiResult): Evidence {
  return {
    id: 'aqi',
    kind: 'air-quality',
    title: `Air quality index ${aqi.index} (${aqi.category})`,
    detail:
      `Dominant pollutant: ${aqi.dominant}. ` +
      'Instantaneous model estimate on the CPCB scale, not an official 24-hour reading.',
    source: 'Open-Meteo (CAMS) with CPCB breakpoints',
    verified: true,
    value: aqi.index,
  }
}

/** Air quality at the person's location, when they gave one. A failed lookup is reported, never hidden. */
async function aqiEvidence(context: VerifyContext): Promise<Evidence[]> {
  if (context.lat === undefined || context.lon === undefined) return []
  try {
    const aqi = await fetchAqi(context.providers.fetchJson, context.lat, context.lon)
    return aqi ? [airQualityEvidence(aqi)] : []
  } catch {
    const origin = { id: 'aqi', kind: 'air-quality', source: 'Open-Meteo' } as const
    return [unverifiedEvidence(origin, 'Air quality unavailable', 'The air-quality lookup failed.')]
  }
}

/** Interactions from the curated table, then air quality. */
export async function verifyClinicalInput(extract: ClinicalExtract, context: VerifyContext): Promise<Evidence[]> {
  return [...flaggedInteractions(extract).map(interactionEvidence), ...(await aqiEvidence(context))]
}
