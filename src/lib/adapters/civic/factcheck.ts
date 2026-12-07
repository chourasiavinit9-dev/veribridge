import { z } from 'zod'

import type { JsonFetcher } from '../../ai/providers'
import { LIMITS } from '../../constants'
import { type EvidenceOrigin, unverifiedEvidence } from '../../core/evidence'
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
const claimOrigin = (index: number, source: string): EvidenceOrigin => ({
  id: `claim-${index + 1}`,
  kind: 'fact-check',
  source,
})

/** Pure mapping from an API response to evidence, so it can be tested without the network. */
export function evidenceFromFactCheck(raw: unknown, index: number, claim: string): Evidence {
  const parsed = ResponseSchema.safeParse(raw)
  const review = parsed.success
    ? parsed.data.claims?.flatMap((item) => item.claimReview ?? []).find((entry) => entry.textualRating)
    : undefined
  if (!review?.textualRating) {
    const title = `No published fact-check found for: ${claim}`
    return unverifiedEvidence(
      claimOrigin(index, SEARCH_SOURCE),
      title,
      'Absence of a fact-check does not make a claim true.',
    )
  }
  const publisher = review.publisher?.name ?? 'a fact-checker'
  const falseClaim = FALSE_RATING.test(review.textualRating)
  return {
    id: `claim-${index + 1}`,
    kind: 'fact-check',
    title: `${falseClaim ? 'Fact-checked as false or misleading' : 'Fact-checked'}: ${claim}`,
    detail: `${publisher} rated a matching claim "${review.textualRating}".`,
    source: SEARCH_SOURCE,
    verified: true,
    ...(falseClaim ? { refutes: true } : {}),
  }
}

async function checkClaim(fetchJson: JsonFetcher, claim: string, index: number, apiKey: string): Promise<Evidence> {
  try {
    return evidenceFromFactCheck(await fetchJson(factCheckUrl(claim, apiKey)), index, claim)
  } catch {
    return unverifiedEvidence(
      claimOrigin(index, SOURCE),
      `Fact-check lookup failed for: ${claim}`,
      'Treat the claim as unverified.',
    )
  }
}

export async function checkClaims(
  fetchJson: JsonFetcher,
  claims: readonly string[],
  apiKey: string | undefined,
): Promise<Evidence[]> {
  if (!apiKey) {
    const notConfigured: EvidenceOrigin = { id: 'claim-0', kind: 'fact-check', source: SOURCE }
    return [unverifiedEvidence(notConfigured, 'Fact check not configured', 'Set FACT_CHECK_API_KEY to look claims up.')]
  }
  return Promise.all(
    claims.slice(0, LIMITS.FACT_CHECK_CLAIMS).map((claim, index) => checkClaim(fetchJson, claim, index, apiKey)),
  )
}

/** True when any looked-up claim matches a published fact-check that rates it false or misleading. */
export function hasFalseVerdict(evidence: readonly Evidence[]): boolean {
  return evidence.some((item) => item.kind === 'fact-check' && item.refutes === true)
}
