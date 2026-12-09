// What Gemini must extract from a civic report, forward or rumour.

import { z } from 'zod'

import { INCIDENT_KINDS, LIMITS } from '@/lib/constants'

const shortText = z.string().trim().min(1).max(LIMITS.SHORT_TEXT_CHARS)

/** What Gemini must extract from a messy civic report, forward or rumour. */
export const CivicExtractSchema = z.object({
  mediaText: z
    .string()
    .max(LIMITS.TEXT_CHARS)
    .describe('Verbatim transcript of any voice note and any text visible in a photo, or an empty string.'),
  incidentKind: z
    .enum(INCIDENT_KINDS)
    .describe('Use "rumor" when the text is a forwarded claim rather than a first-hand report.'),
  summary: shortText.describe('One neutral sentence describing what is reported.'),
  locationText: shortText.nullable(),
  severity: z.enum(['low', 'medium', 'high']).nullable(),
  claims: z.array(shortText).max(LIMITS.CLAIMS).describe('Distinct factual claims that could be fact-checked.'),
})

export type CivicExtract = z.infer<typeof CivicExtractSchema>
