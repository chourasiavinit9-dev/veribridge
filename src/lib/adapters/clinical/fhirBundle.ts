// Builds a minimal FHIR R4 bundle from extracted facts.

import { z } from 'zod'

import { LIMITS } from '@/lib/constants'

import type { ClinicalExtract } from './clinicalExtractSchema'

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
