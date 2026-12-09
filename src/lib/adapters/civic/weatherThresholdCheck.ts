import { z } from 'zod'

import type { JsonFetcher } from '../../ai/aiProviders'
import { COORDINATE_DECIMALS, EARTHQUAKE, WEATHER_THRESHOLDS } from '../../constants'
import type { Evidence } from '../../core/bridgeSchemas'
import { type EvidenceOrigin, unverifiedEvidence } from '../../core/unverifiedEvidence'

/* Corroboration of hazard reports from public data: the USGS earthquake feed, and Open-Meteo weather against IMD
 * thresholds. */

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

export async function corroborateEarthquake(fetchJson: JsonFetcher, lat: number, lon: number): Promise<Evidence> {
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

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
const SOURCE = 'Open-Meteo daily weather (yesterday and today) checked against IMD thresholds'

const DailySchema = z.object({
  daily: z.object({
    precipitation_sum: z.array(z.number().nullable()),
    temperature_2m_max: z.array(z.number().nullable()),
  }),
})

interface DailyWeather {
  maxRainMm: number
  maxTempC: number
}

export function weatherUrl(lat: number, lon: number): string {
  const params = new URLSearchParams({
    latitude: lat.toFixed(COORDINATE_DECIMALS.LOOKUP),
    longitude: lon.toFixed(COORDINATE_DECIMALS.LOOKUP),
    daily: 'precipitation_sum,temperature_2m_max',
    past_days: '1',
    forecast_days: '1',
    timezone: 'auto',
  })
  return `${FORECAST_URL}?${params.toString()}`
}

export function parseDailyWeather(raw: unknown): DailyWeather | undefined {
  const parsed = DailySchema.safeParse(raw)
  if (!parsed.success) return undefined
  const max = (values: Array<number | null>): number | undefined => {
    const present = values.filter((value): value is number => value !== null)
    return present.length > 0 ? Math.max(...present) : undefined
  }
  const maxRainMm = max(parsed.data.daily.precipitation_sum)
  const maxTempC = max(parsed.data.daily.temperature_2m_max)
  return maxRainMm === undefined || maxTempC === undefined ? undefined : { maxRainMm, maxTempC }
}

/** Flood reports are corroborated by heavy rain (IMD: 64.5 mm or more in a day). */
export function floodEvidence(weather: DailyWeather): Evidence {
  const heavy = weather.maxRainMm >= WEATHER_THRESHOLDS.HEAVY_RAIN_MM
  return {
    id: 'weather',
    kind: 'weather',
    title: heavy
      ? `Heavy rain: ${weather.maxRainMm.toFixed(1)} mm in a day`
      : `No heavy rain (${weather.maxRainMm.toFixed(1)} mm max in a day)`,
    detail: heavy
      ? `Rainfall meets the IMD "heavy rain" threshold of ${WEATHER_THRESHOLDS.HEAVY_RAIN_MM} mm, which supports the ` +
        'flood report.'
      : 'Rainfall is below the IMD heavy-rain threshold; flooding may still have other causes.',
    source: SOURCE,
    verified: true,
    value: weather.maxRainMm,
    corroborates: heavy,
  }
}

function heatLevel(maxTempC: number): string {
  if (maxTempC >= WEATHER_THRESHOLDS.HEAT_WAVE_C) return 'heat-wave level'
  if (maxTempC >= WEATHER_THRESHOLDS.HOT_PLAINS_C)
    return `above the ${WEATHER_THRESHOLDS.HOT_PLAINS_C} °C plains baseline`
  return 'below heat-wave levels'
}

/**
 * Heat reports: IMD considers 40 °C on the plains as the heat-wave baseline and 45 °C as a heat wave by actual
 * temperature.
 */
export function heatEvidence(weather: DailyWeather): Evidence {
  const { maxTempC } = weather
  const level = heatLevel(maxTempC)
  return {
    id: 'weather',
    kind: 'weather',
    title: `Maximum temperature ${maxTempC.toFixed(1)} °C (${level})`,
    detail:
      'IMD declares heat waves per region over two days; this is a single-location model ' +
      'value, not an IMD declaration.',
    source: SOURCE,
    verified: true,
    value: maxTempC,
    corroborates: maxTempC >= WEATHER_THRESHOLDS.HOT_PLAINS_C,
  }
}

const uncorroborated = (title: string): Evidence =>
  unverifiedEvidence({ id: 'weather', kind: 'weather', source: SOURCE }, title, 'Could not corroborate the report.')

export async function checkWeather(
  fetchJson: JsonFetcher,
  kind: 'flood' | 'heat',
  lat: number,
  lon: number,
): Promise<Evidence> {
  try {
    const weather = parseDailyWeather(await fetchJson(weatherUrl(lat, lon)))
    if (!weather) return uncorroborated('Weather data unreadable')
    return kind === 'flood' ? floodEvidence(weather) : heatEvidence(weather)
  } catch {
    return uncorroborated('Weather lookup failed')
  }
}
