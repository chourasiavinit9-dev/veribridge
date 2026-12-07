import { z } from 'zod'
import type { JsonFetcher } from '../../ai/providers'
import type { Evidence } from '../../core/types'

const FEED_URL = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson'
const NEARBY_KM = 500
const EARTH_RADIUS_KM = 6371

const FeedSchema = z.object({
  features: z.array(
    z.object({
      properties: z.object({ mag: z.number().nullable() }),
      geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]).rest(z.number()) }),
    }),
  ),
})

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (degrees: number): number => (degrees * Math.PI) / 180
  const a =
    Math.sin(toRad(lat2 - lat1) / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lon2 - lon1) / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a))
}

export function evidenceFromFeed(raw: unknown, lat: number, lon: number): Evidence {
  const base = { id: 'usgs', source: 'USGS earthquake feed (M2.5+, past 24h)' }
  const parsed = FeedSchema.safeParse(raw)
  if (!parsed.success)
    return {
      ...base,
      title: 'Earthquake feed unreadable',
      detail: 'Could not corroborate the report.',
      verified: false,
    }
  const nearby = parsed.data.features.filter((feature) => {
    const [eventLon, eventLat] = feature.geometry.coordinates
    return distanceKm(lat, lon, eventLat, eventLon) <= NEARBY_KM
  })
  const strongest = Math.max(0, ...nearby.map((feature) => feature.properties.mag ?? 0))
  return nearby.length === 0
    ? {
        ...base,
        title: 'No M2.5+ earthquake within 500 km in the past 24h',
        detail: 'The report is not corroborated by the USGS feed.',
        verified: true,
        value: 0,
        corroborates: false,
      }
    : {
        ...base,
        title: `${nearby.length} M2.5+ event(s) within 500 km, strongest M${strongest.toFixed(1)}`,
        detail: 'The USGS feed corroborates seismic activity near the reported location.',
        verified: true,
        value: nearby.length,
        corroborates: true,
      }
}

export async function corroborateEarthquake(fetchJson: JsonFetcher, lat: number, lon: number): Promise<Evidence> {
  try {
    return evidenceFromFeed(await fetchJson(FEED_URL), lat, lon)
  } catch {
    return {
      id: 'usgs',
      title: 'Earthquake feed unavailable',
      detail: 'Could not corroborate the report.',
      source: 'USGS',
      verified: false,
    }
  }
}
