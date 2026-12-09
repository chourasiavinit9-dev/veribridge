// Checks an earthquake report against the USGS feed.

import { z } from 'zod'

import type { JsonFetcher } from '@/lib/ai/aiProviders'
import { EARTHQUAKE } from '@/lib/constants'
import type { Evidence } from '@/lib/core/bridgeSchemas'
import { type EvidenceOrigin, unverifiedEvidence } from '@/lib/core/unverifiedEvidence'

const FEED_URL = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson'
const DEGREES_PER_HALF_TURN = 180
const RADIANS_PER_DEGREE = Math.PI / DEGREES_PER_HALF_TURN
const FEED_ORIGIN: EvidenceOrigin = { id: 'usgs', kind: 'earthquake', source: 'USGS earthquake feed (M2.5+, past 24h)' }

const FeedSchema = z.object({
  features: z.array(
    z.object({
      properties: z.object({ mag: z.number().nullable() }),
      geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]).rest(z.number()) }),
    }),
  ),
})

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (degrees: number): number => degrees * RADIANS_PER_DEGREE
  const a =
    Math.sin(toRad(lat2 - lat1) / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lon2 - lon1) / 2) ** 2
  return 2 * EARTHQUAKE.EARTH_RADIUS_KM * Math.asin(Math.sqrt(a))
}

type Feature = z.infer<typeof FeedSchema>['features'][number]

function nearbyEvents(features: readonly Feature[], lat: number, lon: number): Feature[] {
  return features.filter((feature) => {
    const [eventLon, eventLat] = feature.geometry.coordinates
    return distanceKm(lat, lon, eventLat, eventLon) <= EARTHQUAKE.NEARBY_KM
  })
}

function quakeEvidence(nearby: readonly Feature[]): Evidence {
  if (nearby.length === 0) {
    return {
      ...FEED_ORIGIN,
      title: `No M2.5+ earthquake within ${EARTHQUAKE.NEARBY_KM} km in the past 24h`,
      detail: 'The report is not corroborated by the USGS feed.',
      verified: true,
      value: 0,
      corroborates: false,
    }
  }
  const strongest = Math.max(0, ...nearby.map((feature) => feature.properties.mag ?? 0))
  return {
    ...FEED_ORIGIN,
    title: `${nearby.length} M2.5+ event(s) within ${EARTHQUAKE.NEARBY_KM} km, strongest M${strongest.toFixed(1)}`,
    detail: 'The USGS feed corroborates seismic activity near the reported location.',
    verified: true,
    value: nearby.length,
    corroborates: true,
  }
}

export function evidenceFromFeed(raw: unknown, lat: number, lon: number): Evidence {
  const parsed = FeedSchema.safeParse(raw)
  if (!parsed.success) {
    return {
      ...FEED_ORIGIN,
      title: 'Earthquake feed unreadable',
      detail: 'Could not corroborate the report.',
      verified: false,
    }
  }
  return quakeEvidence(nearbyEvents(parsed.data.features, lat, lon))
}

export async function earthquakeCheckFor(fetchJson: JsonFetcher, lat: number, lon: number): Promise<Evidence> {
  try {
    return evidenceFromFeed(await fetchJson(FEED_URL), lat, lon)
  } catch {
    return unverifiedEvidence(
      { id: 'usgs', kind: 'earthquake', source: 'USGS' },
      'Earthquake feed unavailable',
      'Could not corroborate the report.',
    )
  }
}
