import { z } from 'zod'
import type { JsonFetcher } from '../../ai/providers'
import type { Evidence } from '../../core/types'

const FACT_CHECK_URL = 'https://factchecktools.googleapis.com/v1alpha1/claims:search'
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
  return `${FACT_CHECK_URL}?${new URLSearchParams({ query: claim, languageCode: 'en', pageSize: '3', key: apiKey }).toString()}`
}

/** Pure mapping from an API response to evidence, so it can be tested without the network. */
export function evidenceFromFactCheck(raw: unknown, index: number, claim: string): Evidence {
  const id = `claim-${index + 1}`
  const parsed = ResponseSchema.safeParse(raw)
  const review = parsed.success
    ? parsed.data.claims?.flatMap((item) => item.claimReview ?? []).find((entry) => entry.textualRating)
    : undefined
  if (!review?.textualRating) {
    return {
      id,
      title: `No published fact-check found for: ${claim}`,
      detail: 'Absence of a fact-check does not make a claim true.',
      source: 'Google Fact Check Tools (text search)',
      verified: false,
    }
  }
  const publisher = review.publisher?.name ?? 'a fact-checker'
  const falseClaim = FALSE_RATING.test(review.textualRating)
  return {
    id,
    title: `${falseClaim ? 'Fact-checked as false or misleading' : 'Fact-checked'}: ${claim}`,
    detail: `${publisher} rated a matching claim "${review.textualRating}".`,
    source: 'Google Fact Check Tools (text search)',
    verified: true,
  }
}

export async function checkClaims(
  fetchJson: JsonFetcher,
  claims: readonly string[],
  apiKey: string | undefined,
): Promise<Evidence[]> {
  if (!apiKey) {
    return [
      {
        id: 'claim-0',
        title: 'Fact check not configured',
        detail: 'Set FACT_CHECK_API_KEY to look claims up.',
        source: 'Google Fact Check Tools',
        verified: false,
      },
    ]
  }
  return Promise.all(
    claims.slice(0, 3).map(async (claim, index) => {
      try {
        return evidenceFromFactCheck(await fetchJson(factCheckUrl(claim, apiKey)), index, claim)
      } catch {
        return {
          id: `claim-${index + 1}`,
          title: `Fact-check lookup failed for: ${claim}`,
          detail: 'Treat the claim as unverified.',
          source: 'Google Fact Check Tools',
          verified: false,
        }
      }
    }),
  )
}

export function hasFalseVerdict(evidence: readonly Evidence[]): boolean {
  return evidence.some(
    (item) => item.id.startsWith('claim-') && item.verified && item.title.startsWith('Fact-checked as false'),
  )
}
