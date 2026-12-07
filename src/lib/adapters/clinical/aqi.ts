import { z } from 'zod'

import type { JsonFetcher } from '../../ai/providers'
import { COORDINATE_DECIMALS } from '../../constants'
import { CPCB_BREAKPOINTS, CPCB_CATEGORIES, CPCB_INDEX_BOUNDS, CPCB_MAX_INDEX, type Pollutant } from '../../data/cpcb'

type Category = (typeof CPCB_CATEGORIES)[number]

export function subIndex(pollutant: Pollutant, concentration: number): number {
  const bounds = CPCB_BREAKPOINTS[pollutant]
  let lowBound = 0
  let lowIndex = 0
  for (const [band, highBound] of bounds.entries()) {
    const highIndex = CPCB_INDEX_BOUNDS[band] ?? CPCB_MAX_INDEX
    if (concentration <= highBound) {
      return Math.round(lowIndex + ((highIndex - lowIndex) * (concentration - lowBound)) / (highBound - lowBound))
    }
    lowBound = highBound
    lowIndex = highIndex
  }
  return CPCB_MAX_INDEX
}

export function categoryFor(index: number): Category {
  const band = CPCB_INDEX_BOUNDS.findIndex((bound) => index <= bound)
  return CPCB_CATEGORIES[band === -1 ? CPCB_CATEGORIES.length - 1 : band] ?? 'Severe'
}

type Concentrations = Partial<Record<Pollutant, number>>

export interface AqiResult {
  index: number
  category: Category
  dominant: Pollutant
}

const isReading = (entry: [string, number | undefined]): entry is [Pollutant, number] =>
  Object.hasOwn(CPCB_BREAKPOINTS, entry[0]) && entry[1] !== undefined

/** Overall AQI is the worst sub-index, as in the CPCB method. Returns undefined when nothing was measured. */
export function computeAqi(concentrations: Concentrations): AqiResult | undefined {
  let best: AqiResult | undefined
  for (const [pollutant, value] of Object.entries(concentrations).filter(isReading)) {
    const index = subIndex(pollutant, value)
    if (!best || index > best.index) best = { index, category: categoryFor(index), dominant: pollutant }
  }
  return best
}

const HourlySchema = z.object({
  hourly: z.object({
    pm10: z.array(z.number().nullable()),
    pm2_5: z.array(z.number().nullable()),
    nitrogen_dioxide: z.array(z.number().nullable()),
    sulphur_dioxide: z.array(z.number().nullable()),
    ozone: z.array(z.number().nullable()),
    carbon_monoxide: z.array(z.number().nullable()),
  }),
})

const AIR_QUALITY_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality'

export function airQualityUrl(lat: number, lon: number): string {
  const params = new URLSearchParams({
    latitude: lat.toFixed(COORDINATE_DECIMALS.LOOKUP),
    longitude: lon.toFixed(COORDINATE_DECIMALS.LOOKUP),
    hourly: 'pm10,pm2_5,nitrogen_dioxide,sulphur_dioxide,ozone,carbon_monoxide',
    forecast_hours: '1',
  })
  return `${AIR_QUALITY_URL}?${params.toString()}`
}

const MICROGRAMS_PER_MILLIGRAM = 1000

/** Open-Meteo reports CO in ug/m3; CPCB uses mg/m3. Values are instantaneous model estimates, not 24h CPCB averages. */
export function parseAirQuality(raw: unknown): Concentrations | undefined {
  const parsed = HourlySchema.safeParse(raw)
  if (!parsed.success) return undefined
  const { hourly } = parsed.data
  const pick = (series: Array<number | null>): number | undefined => series[0] ?? undefined
  const carbonMonoxide = pick(hourly.carbon_monoxide)
  const entries: Array<[Pollutant, number | undefined]> = [
    ['pm25', pick(hourly.pm2_5)],
    ['pm10', pick(hourly.pm10)],
    ['no2', pick(hourly.nitrogen_dioxide)],
    ['so2', pick(hourly.sulphur_dioxide)],
    ['o3', pick(hourly.ozone)],
    ['co', carbonMonoxide === undefined ? undefined : carbonMonoxide / MICROGRAMS_PER_MILLIGRAM],
  ]
  const present = entries.filter((entry): entry is [Pollutant, number] => entry[1] !== undefined)
  return present.length > 0 ? Object.fromEntries(present) : undefined
}

export async function fetchAqi(fetchJson: JsonFetcher, lat: number, lon: number): Promise<AqiResult | undefined> {
  const concentrations = parseAirQuality(await fetchJson(airQualityUrl(lat, lon)))
  return concentrations ? computeAqi(concentrations) : undefined
}
