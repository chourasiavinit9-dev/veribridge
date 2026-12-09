// Wires the clinical adapter from its schema, rules, verification and plan.

import { defineAdapter } from '@/lib/core/adapterContract'

import { buildClinicalPlan } from './buildClinicalPlan'
import { ClinicalExtractSchema } from './clinicalExtractSchema'
import { CLINICAL_GATES, clinicalFloor } from './clinicalRules'
import { verifyClinicalInput } from './verifyClinicalInput'

/** Wires the clinical adapter together from its schema, rules, verification and plan modules. */
export const clinicalAdapter = defineAdapter({
  id: 'clinical',
  label: 'Medical history, medicines or symptoms',
  description:
    'Messy notes, a photo of a prescription or a voice note about symptoms become an ' +
    'interaction check, an air-quality advisory and a signed FHIR handoff.',
  placeholder: 'e.g. Mom, 72, takes Ecosprin and Coumadin daily, asthma, lives near Anand Vihar, Delhi',
  extractionSchema: ClinicalExtractSchema,
  extractionInstructions:
    'Extract medications, symptoms, conditions and allergies exactly as the user wrote them. Do not diagnose.',
  gateQuestions: CLINICAL_GATES,
  floor: clinicalFloor,
  verify: verifyClinicalInput,
  plan: buildClinicalPlan,
})
