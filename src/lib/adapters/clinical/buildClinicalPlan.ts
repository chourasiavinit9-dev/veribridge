import type { PlanDraft, PlanInput } from '../../core/adapterContract'
import type { Action, Artifacts, Evidence } from '../../core/bridgeSchemas'
import { createPacket, keyId, packetQrSvg, publicKeyB64 } from '../../core/signedPacket'
import { CPCB_POOR_FROM } from '../../data/cpcbAirQualityBands'
import type { ClinicalExtract } from './clinicalExtractSchema'
import { buildBundle } from './fhirBundle'
import { flaggedInteractions, isInteraction } from './verifyClinicalInput'

/* The clinical plan: ranked actions and the signed handoff packet with its QR code. */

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
  if (!aqi || (aqi.value ?? 0) < CPCB_POOR_FROM) return []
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

/** The signed handoff: always the packet and its key, plus a QR code when the packet is small enough to scan. */
type ClinicalArtifacts = Required<Pick<Artifacts, 'packet' | 'publicKey' | 'keyId'>> & Pick<Artifacts, 'qrSvg'>

async function handoffArtifacts(
  extract: ClinicalExtract,
  evidence: readonly Evidence[],
  now: Date,
): Promise<ClinicalArtifacts> {
  const interactions = evidence.filter(isInteraction).map((item) => item.title)
  const packet = createPacket({ bundle: buildBundle(extract), interactions }, now)
  const qr = await packetQrSvg(packet)
  return { packet, publicKey: publicKeyB64(), keyId: keyId(), ...(qr ? { qrSvg: qr } : {}) }
}

function headline(interactionCount: number): string {
  if (interactionCount === 0) return 'No known interaction found in the seed table. This is not a safety guarantee.'
  return `${interactionCount} medicine interaction(s) need a professional check.`
}

export async function buildClinicalPlan(input: PlanInput<ClinicalExtract>): Promise<PlanDraft> {
  const actions = clinicalActions(input.extract, input.evidence)
  const artifacts = await handoffArtifacts(input.extract, input.evidence, input.now)
  return { headline: headline(input.evidence.filter(isInteraction).length), actions, artifacts }
}
