import 'server-only'

import type { JsonFetcher } from '../../ai/providers'
import type { VerifyContext } from '../../core/adapter'
import type { Evidence } from '../../core/types'
import { checkClaims } from './factcheck'
import type { CivicExtract } from './schema'
import { corroborateEarthquake } from './usgs'
import { checkWeather } from './weather'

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
export async function verifyCivic(extract: CivicExtract, context: VerifyContext): Promise<Evidence[]> {
  const { fetchJson } = context.providers
  const claims = await claimEvidence(extract, fetchJson)
  if (context.lat === undefined || context.lon === undefined) return claims
  return [...claims, ...(await hazardEvidence(extract.incidentKind, fetchJson, context.lat, context.lon))]
}
