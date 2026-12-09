import 'server-only'

import { z } from 'zod'

import type { JsonFetcher } from '../../ai/aiProviders'
import { LIMITS } from '../../constants'
import type { VerifyContext } from '../../core/adapterContract'
import type { Evidence } from '../../core/bridgeSchemas'
import { type EvidenceOrigin, unverifiedEvidence } from '../../core/unverifiedEvidence'
import type { CivicExtract } from './civicExtractSchema'
import { checkWeather, corroborateEarthquake } from './weatherThresholdCheck'

/* Civic verification: claims looked up with Google Fact Check Tools, then the hazard check for the reported place. */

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

/** Evidence ids are numbered per claim from 1; `claim-0` is the single "not configured" item. */
const claimOrigin = (index: number, source: string): EvidenceOrigin => ({
  id: `claim-${index + 1}`,
  kind: 'fact-check',
  source,
})
const NOT_CONFIGURED: EvidenceOrigin = { id: 'claim-0', kind: 'fact-check', source: SOURCE }

/** The first review in the response that carries a rating, if any. */
function firstRatedReview(raw: unknown): { publisher?: string; rating: string } | undefined {
  const parsed = ResponseSchema.safeParse(raw)
  if (!parsed.success) return undefined
  const review = parsed.data.claims?.flatMap((item) => item.claimReview ?? []).find((entry) => entry.textualRating)
  return review?.textualRating ? { publisher: review.publisher?.name, rating: review.textualRating } : undefined
}

/** Pure mapping from an API response to evidence, so it can be tested without the network. */
export function evidenceFromFactCheck(raw: unknown, index: number, claim: string): Evidence {
  const origin = claimOrigin(index, SEARCH_SOURCE)
  const review = firstRatedReview(raw)
  if (!review) {
    const title = `No published fact-check found for: ${claim}`
    return unverifiedEvidence(origin, title, 'Absence of a fact-check does not make a claim true.')
  }
  const publisher = review.publisher ?? 'a fact-checker'
  const falseClaim = FALSE_RATING.test(review.rating)
  return {
    id: origin.id,
    kind: origin.kind,
    title: `${falseClaim ? 'Fact-checked as false or misleading' : 'Fact-checked'}: ${claim}`,
    detail: `${publisher} rated a matching claim "${review.rating}".`,
    source: origin.source,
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
    return [
      unverifiedEvidence(NOT_CONFIGURED, 'Fact check not configured', 'Set FACT_CHECK_API_KEY to look claims up.'),
    ]
  }
  return Promise.all(
    claims.slice(0, LIMITS.FACT_CHECK_CLAIMS).map((claim, index) => checkClaim(fetchJson, claim, index, apiKey)),
  )
}

/** True when any looked-up claim matches a published fact-check that rates it false or misleading. */
export function hasFalseVerdict(evidence: readonly Evidence[]): boolean {
  return evidence.some((item) => item.kind === 'fact-check' && item.refutes === true)
}

/** Forwards and reports with checkable claims are looked up with Google Fact Check Tools. */
async function claimEvidence(extract: CivicExtract, fetchJson: JsonFetcher): Promise<Evidence[]> {
  if (extract.incidentKind !== 'rumor' && extract.claims.length === 0) return []
  return checkClaims(fetchJson, extract.claims, process.env.FACT_CHECK_API_KEY?.trim() || undefined)
}

/** Earthquakes are checked against USGS; floods and heat against Open-Meteo with IMD thresholds. */
async function hazardEvidence(kind: CivicExtract['incidentKind'], fetchJson: JsonFetcher, lat: number, lon: number) {
  if (kind === 'earthquake') return [await corroborateEarthquake(fetchJson, lat, lon)]
  if (kind === 'flood' || kind === 'heat') return [await checkWeather(fetchJson, kind, lat, lon)]
  return []
}

/** Claims first, then the hazard check for the reported location. */
export async function verifyCivicReport(extract: CivicExtract, context: VerifyContext): Promise<Evidence[]> {
  const { fetchJson } = context.providers
  const claims = await claimEvidence(extract, fetchJson)
  if (context.lat === undefined || context.lon === undefined) return claims
  return [...claims, ...(await hazardEvidence(extract.incidentKind, fetchJson, context.lat, context.lon))]
}
