import { z } from 'zod'

import { LIMITS } from '../../constants'
import type { PlanDraft, PlanInput } from '../../core/adapterContract'
import type { Action, Artifacts, Evidence } from '../../core/bridgeSchemas'
import { createPacket, keyId, packetQrSvg, publicKeyB64 } from '../../core/signedPacket'
import { CPCB_POOR_FROM } from '../../data/cpcbAirQualityBands'
import type { ClinicalExtract } from './clinicalExtractSchema'
import { flaggedInteractions, isInteraction } from './verifyClinicalInput'

/* The clinical plan: ranked actions, the FHIR bundle, and the signed handoff packet with its QR code. */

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

const CodeableText = z.object({ text: z.string().min(1) })
const SubjectRef = z.object({ display: z.string() })

const ConditionSchema = z.object({
  resourceType: z.literal('Condition'),
  code: CodeableText,
  subject: SubjectRef,
  verificationStatus: z.object({ coding: z.array(z.object({ system: z.string(), code: z.string() })).min(1) }),
})

const MedicationStatementSchema = z.object({
  resourceType: z.literal('MedicationStatement'),
  status: z.literal('unknown'),
  medicationCodeableConcept: CodeableText,
  subject: SubjectRef,
  dosage: z.array(z.object({ text: z.string() })).optional(),
})

const AllergySchema = z.object({
  resourceType: z.literal('AllergyIntolerance'),
  code: CodeableText,
  patient: SubjectRef,
})

/** Structural check only (required fields and resource types). It is not full HL7 IPS profile validation. */
export const BundleSchema = z.object({
  resourceType: z.literal('Bundle'),
  type: z.literal('collection'),
  entry: z
    .array(z.object({ resource: z.union([ConditionSchema, MedicationStatementSchema, AllergySchema]) }))
    .max(LIMITS.BUNDLE_ENTRIES),
})

export type Bundle = z.infer<typeof BundleSchema>

const SUBJECT = { display: 'patient (not identified in this packet)' }
/** HL7 defines this code-system identifier with http://; it is a name, never fetched. */
// eslint-disable-next-line sonarjs/no-clear-text-protocols -- HL7 identifier, not a network address
const CONDITION_VERIFICATION_SYSTEM = 'http://terminology.hl7.org/CodeSystem/condition-ver-status'
const UNCONFIRMED = { coding: [{ system: CONDITION_VERIFICATION_SYSTEM, code: 'unconfirmed' }] }

/** Builds a minimal FHIR R4 collection from extracted facts. No names or identifiers are included. */
export function buildBundle(extract: ClinicalExtract): Bundle {
  const conditions = [...extract.conditions, ...extract.symptoms].map((text) => ({
    resource: { resourceType: 'Condition' as const, code: { text }, subject: SUBJECT, verificationStatus: UNCONFIRMED },
  }))
  const medications = extract.medications.map((medication) => ({
    resource: {
      resourceType: 'MedicationStatement' as const,
      status: 'unknown' as const,
      medicationCodeableConcept: { text: medication.name },
      subject: SUBJECT,
      ...(medication.dose ? { dosage: [{ text: medication.dose }] } : {}),
    },
  }))
  const allergies = extract.allergies.map((text) => ({
    resource: { resourceType: 'AllergyIntolerance' as const, code: { text }, patient: SUBJECT },
  }))
  return BundleSchema.parse({
    resourceType: 'Bundle',
    type: 'collection',
    entry: [...conditions, ...medications, ...allergies],
  })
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
