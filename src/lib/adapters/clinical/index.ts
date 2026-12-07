import { defineAdapter } from '../../core/adapter'
import { clinicalFloor } from './emergency'
import { verifyClinical } from './evidence'
import { CLINICAL_GATES } from './gates'
import { planClinical } from './plan'
import { ClinicalExtractSchema } from './schema'

/** Wires the clinical adapter together; each part lives in its own file beside this one. */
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
  verify: verifyClinical,
  plan: planClinical,
})
