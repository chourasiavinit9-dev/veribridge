// What Gemini must extract from messy medical input.

import { z } from 'zod'

import { LIMITS } from '@/lib/constants'

const shortText = z.string().trim().min(1).max(LIMITS.SHORT_TEXT_CHARS)

const MedicationSchema = z.object({
  name: shortText.describe('Drug name exactly as written by the user (brand or generic).'),
  dose: shortText.nullable().describe('Dose text exactly as written, or null if not stated.'),
})

/** What Gemini must extract from messy medical input. Nothing here is inferred or diagnosed. */
export const ClinicalExtractSchema = z.object({
  mediaText: z
    .string()
    .max(LIMITS.TEXT_CHARS)
    .describe('Verbatim transcript of any voice note and any text visible in a photo, or an empty string.'),
  ageYears: z.number().int().min(0).max(LIMITS.MAX_AGE_YEARS).nullable(),
  symptoms: z.array(shortText).max(LIMITS.LIST_ITEMS),
  medications: z.array(MedicationSchema).max(LIMITS.LIST_ITEMS),
  conditions: z.array(shortText).max(LIMITS.LIST_ITEMS),
  allergies: z.array(shortText).max(LIMITS.LIST_ITEMS),
  hasRespiratoryCondition: z.boolean().describe('True only if asthma, COPD or similar is explicitly stated.'),
})

export type ClinicalExtract = z.infer<typeof ClinicalExtractSchema>
