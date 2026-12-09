import { z } from 'zod'

import type { JsonFetcher } from '../../ai/aiProviders'
import { COORDINATE_DECIMALS } from '../../constants'
import type { VerifyContext } from '../../core/adapterContract'
import type { Evidence } from '../../core/bridgeSchemas'
import { unverifiedEvidence } from '../../core/unverifiedEvidence'
import {
  type AqiCategory,
  CPCB_BANDS,
  CPCB_MAX_INDEX,
  CPCB_TOP_CATEGORY,
  type Pollutant,
  POLLUTANTS,
} from '../../data/cpcbAirQualityBands'
import { BRAND_ALIASES, type Interaction, INTERACTIONS } from '../../data/drugInteractions'
import type { ClinicalExtract } from './clinicalExtractSchema'

/* Clinical verification: medicine interactions from the curated table, and air quality from Open-Meteo on the CPCB
 * scale. */

export function normaliseDrug(name: string): string {
  // The first word only: "Ecosprin 75 mg" and "ecosprin-75" both become "ecosprin".
  const key = name
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .trim()
    .split(/\s+/, 1)
    .join('')
  return BRAND_ALIASES[key] ?? key
}

function matches(interaction: Interaction, a: string, b: string): boolean {
  const [first, second] = interaction.drugs
  return (first === a && second === b) || (first === b && second === a)
}

/** Every known interaction between distinct drugs in the list, each reported once. */
export function findInteractions(names: readonly string[]): Interaction[] {
  const generics = [...new Set(names.map(normaliseDrug).filter((name) => name.length > 0))]
  return generics.flatMap((a, index) =>
    generics
      .slice(index + 1)
      .flatMap((b) => INTERACTIONS.filter((interaction) => matches(interaction, a, b)).slice(0, 1)),
  )
}

interface Point {
  concentration: number
  index: number
}

/** Linear interpolation inside one band, as the CPCB method prescribes. */
const interpolate = (low: Point, high: Point, concentration: number): number =>
  Math.round(
    low.index +
      ((high.index - low.index) * (concentration - low.concentration)) / (high.concentration - low.concentration),
  )

export function subIndex(pollutant: Pollutant, concentration: number): number {
  let low: Point = { concentration: 0, index: 0 }
  for (const band of CPCB_BANDS) {
    const high = { concentration: band.upTo[pollutant], index: band.index }
    if (concentration <= high.concentration) return interpolate(low, high, concentration)
    low = high
  }
  return CPCB_MAX_INDEX
}

export function categoryFor(index: number): AqiCategory {
  return CPCB_BANDS.find((band) => index <= band.index)?.category ?? CPCB_TOP_CATEGORY
}

type Concentrations = Partial<Record<Pollutant, number>>

interface AqiResult {
  index: number
  category: AqiCategory
  dominant: Pollutant
}

const isReading = (entry: [string, number | undefined]): entry is [Pollutant, number] =>
  POLLUTANTS.has(entry[0]) && entry[1] !== undefined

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

const INTERACTION_SOURCE = 'Curated interaction seed table (not exhaustive)'

/** One interaction found in the extracted medicines, with the evidence id its action points back to. */
interface FlaggedInteraction {
  evidenceId: string
  interaction: Interaction
}

export function flaggedInteractions(extract: ClinicalExtract): FlaggedInteraction[] {
  const names = extract.medications.map((medication) => medication.name)
  return findInteractions(names).map((interaction, index) => ({ evidenceId: `ddi-${index + 1}`, interaction }))
}

export const isInteraction = (item: Evidence): boolean => item.kind === 'interaction'

function interactionEvidence({ evidenceId, interaction }: FlaggedInteraction): Evidence {
  return {
    id: evidenceId,
    kind: 'interaction',
    title: `${interaction.drugs.join(' + ')}: ${interaction.severity}`,
    detail: interaction.note,
    source: INTERACTION_SOURCE,
    verified: true,
  }
}

function airQualityEvidence(aqi: AqiResult): Evidence {
  return {
    id: 'aqi',
    kind: 'air-quality',
    title: `Air quality index ${aqi.index} (${aqi.category})`,
    detail:
      `Dominant pollutant: ${aqi.dominant}. ` +
      'Instantaneous model estimate on the CPCB scale, not an official 24-hour reading.',
    source: 'Open-Meteo (CAMS) with CPCB breakpoints',
    verified: true,
    value: aqi.index,
  }
}

/** Air quality at the person's location, when they gave one. A failed lookup is reported, never hidden. */
async function aqiEvidence(context: VerifyContext): Promise<Evidence[]> {
  if (context.lat === undefined || context.lon === undefined) return []
  try {
    const aqi = await fetchAqi(context.providers.fetchJson, context.lat, context.lon)
    return aqi ? [airQualityEvidence(aqi)] : []
  } catch {
    const origin = { id: 'aqi', kind: 'air-quality', source: 'Open-Meteo' } as const
    return [unverifiedEvidence(origin, 'Air quality unavailable', 'The air-quality lookup failed.')]
  }
}

/** Interactions from the curated table, then air quality. */
export async function verifyClinicalInput(extract: ClinicalExtract, context: VerifyContext): Promise<Evidence[]> {
  return [...flaggedInteractions(extract).map(interactionEvidence), ...(await aqiEvidence(context))]
}
