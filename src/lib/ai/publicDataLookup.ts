// Fetches public data over https from a short allow-list of hosts.

import 'server-only'

import { LIMITS } from '@/lib/constants'

import type { JsonFetcher } from './aiProviders'

/** The only hosts VeriBridge reads public data from; any other URL is refused before a request is made. */
const ALLOWED_HOSTS: ReadonlySet<string> = new Set([
  'air-quality-api.open-meteo.com',
  'api.open-meteo.com',
  'earthquake.usgs.gov',
  'factchecktools.googleapis.com',
])

/**
 * JSON fetch for public reference data (air quality, weather, earthquake feed, fact checks): https only, allow-listed
 * hosts only, and a hard timeout.
 */
export const fetchJson: JsonFetcher = async (url) => {
  const target = new URL(url)
  if (target.protocol !== 'https:') throw new Error('only https lookups are allowed')
  if (!ALLOWED_HOSTS.has(target.hostname)) throw new Error(`lookup host ${target.hostname} is not allowed`)
  const response = await fetch(url, {
    signal: AbortSignal.timeout(LIMITS.LOOKUP_TIMEOUT_MS),
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) throw new Error(`lookup failed with status ${response.status}`)
  const body: unknown = await response.json()
  return body
}
