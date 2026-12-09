// The CPCB air-quality index bands and pollutant breakpoints.

/**
 * CPCB National Air Quality Index tables. Source: CPCB "National Air Quality Index" (2014), checked against
 * PMC-hosted copies. This module holds the numbers; the calculation lives in `adapters/clinical/airQualityIndex.ts`.
 */

export type Pollutant = 'pm25' | 'pm10' | 'no2' | 'so2' | 'o3' | 'co'
export type AqiCategory = 'Good' | 'Satisfactory' | 'Moderate' | 'Poor' | 'Very poor' | 'Severe'

/** The pollutants the table covers, for checking keys that arrive as plain strings. */
export const POLLUTANTS: ReadonlySet<string> = new Set<Pollutant>(['pm25', 'pm10', 'no2', 'so2', 'o3', 'co'])

interface CpcbBand {
  /** Index value at the top of the band. */
  index: number
  category: AqiCategory
  /** Concentration at the top of the band: CO in mg/m3, all others in ug/m3. */
  upTo: Readonly<Record<Pollutant, number>>
}

/** One row per band, lowest first, as the CPCB table prints it. */
export const CPCB_BANDS: readonly CpcbBand[] = [
  { index: 50, category: 'Good', upTo: { pm25: 30, pm10: 50, no2: 40, so2: 40, o3: 50, co: 1 } },
  { index: 100, category: 'Satisfactory', upTo: { pm25: 60, pm10: 100, no2: 80, so2: 80, o3: 100, co: 2 } },
  { index: 200, category: 'Moderate', upTo: { pm25: 90, pm10: 250, no2: 180, so2: 380, o3: 168, co: 10 } },
  { index: 300, category: 'Poor', upTo: { pm25: 120, pm10: 350, no2: 280, so2: 800, o3: 208, co: 17 } },
  { index: 400, category: 'Very poor', upTo: { pm25: 250, pm10: 430, no2: 400, so2: 1600, o3: 748, co: 34 } },
]

/** Above the last band: the top of the scale and its category. */
export const CPCB_MAX_INDEX = 500
export const CPCB_TOP_CATEGORY: AqiCategory = 'Severe'

/** "Poor" starts at this index; from here the clinical plan adds an air-quality action. */
export const CPCB_POOR_FROM = 201
