import { z } from 'zod'

import type { JsonFetcher } from '../../ai/providers'
import { LIMITS } from '../../constants'
import { unverifiedEvidence } from '../../core/evidence'
import type { Evidence } from '../../core/types'

const FACT_CHECK_URL = 'https://factchecktools.googleapis.com/v1alpha1/claims:search'
const SOURCE = 'Google Fact Check Tools'
const SEARCH_SOURCE = `${SOURCE} (text search)`
const FALSE_RATING = /\b(false|fake|hoax|misleading|incorrect|fabricated|satire|no evidence)\b/i

const ResponseSchema = z.object({
  claims: z
    .array(
      z.object({
        text: z.string().optional(),
        claimReview: z
          .array(
            z.object({
              publisher: z.object({ name: z.string().optional() }).optional(),
              textualRating: z.string().optional(),
            }),
          )
          .optional(),
      }),
    )
    .optional(),
})

export function factCheckUrl(claim: string, apiKey: string): string {
  const params = new URLSearchParams({
    query: claim,
    languageCode: 'en',
    pageSize: String(LIMITS.FACT_CHECK_RESULTS),
    key: apiKey,
  })
  return `${FACT_CHECK_URL}?${params.toString()}`
}

/** Pure mapping from an API response to evidence, so it can be tested without the network. */
export function evidenceFromFactCheck(raw: unknown, index: number, claim: string): Evidence {
  const id = `claim-${index + 1}`
  const parsed = ResponseSchema.safeParse(raw)
  const review = parsed.success
    ? parsed.data.claims?.flatMap((item) => item.claimReview ?? []).find((entry) => entry.textualRating)
    : undefined
  if (!review?.textualRating) {
    const title = `No published fact-check found for: ${claim}`
    return unverifiedEvidence(id, title, 'Absence of a fact-check does not make a claim true.', SEARCH_SOURCE)
  }
  const publisher = review.publisher?.name ?? 'a fact-checker'
  const falseClaim = FALSE_RATING.test(review.textualRating)
  return {
    id,
    title: `${falseClaim ? 'Fact-checked as false or misleading' : 'Fact-checked'}: ${claim}`,
    detail: `${publisher} rated a matching claim "${review.textualRating}".`,
    source: SEARCH_SOURCE,
    verified: true,
  }
}

async function checkClaim(fetchJson: JsonFetcher, claim: string, index: number, apiKey: string): Promise<Evidence> {
  try {
    return evidenceFromFactCheck(await fetchJson(factCheckUrl(claim, apiKey)), index, claim)
  } catch {
    return unverifiedEvidence(
      `claim-${index + 1}`,
      `Fact-check lookup failed for: ${claim}`,
      'Treat the claim as unverified.',
      SOURCE,
    )
  }
}

export async function checkClaims(
  fetchJson: JsonFetcher,
  claims: readonly string[],
  apiKey: string | undefined,
): Promise<Evidence[]> {
  if (!apiKey)
    return [
      unverifiedEvidence('claim-0', 'Fact check not configured', 'Set FACT_CHECK_API_KEY to look claims up.', SOURCE),
    ]
  return Promise.all(
    claims.slice(0, LIMITS.FACT_CHECK_CLAIMS).map((claim, index) => checkClaim(fetchJson, claim, index, apiKey)),
  )
}

export function hasFalseVerdict(evidence: readonly Evidence[]): boolean {
  return evidence.some(
    (item) => item.id.startsWith('claim-') && item.verified && item.title.startsWith('Fact-checked as false'),
  )
}
