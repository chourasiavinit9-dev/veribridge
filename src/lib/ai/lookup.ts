import 'server-only'

import { LIMITS } from '../constants'
import type { JsonFetcher } from './providers'

/**
 * HTTPS-only JSON fetch with a hard timeout. Used for public reference data (air quality, earthquake feed, fact
 * checks).
 */
export const fetchJson: JsonFetcher = async (url) => {
  if (!url.startsWith('https://')) throw new Error('only https lookups are allowed')
  const response = await fetch(url, {
    signal: AbortSignal.timeout(LIMITS.LOOKUP_TIMEOUT_MS),
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) throw new Error(`lookup failed with status ${response.status}`)
  const body: unknown = await response.json()
  return body
}
