/**
 * CPCB National Air Quality Index tables. Source: CPCB "National Air Quality Index" (2014), checked against
 * PMC-hosted copies. This module holds the numbers; the calculation lives in `adapters/clinical/aqi.ts`.
 */

export type Pollutant = 'pm25' | 'pm10' | 'no2' | 'so2' | 'o3' | 'co'

/** Upper concentration bound of each band (CO in mg/m3, all others in ug/m3). */
export const CPCB_BREAKPOINTS: Readonly<Record<Pollutant, readonly number[]>> = {
  pm25: [30, 60, 90, 120, 250],
  pm10: [50, 100, 250, 350, 430],
  no2: [40, 80, 180, 280, 400],
  so2: [40, 80, 380, 800, 1600],
  o3: [50, 100, 168, 208, 748],
  co: [1, 2, 10, 17, 34],
}

/** Index value at the upper bound of each band above, and the top of the scale. */
export const CPCB_INDEX_BOUNDS = [50, 100, 200, 300, 400] as const
export const CPCB_MAX_INDEX = 500

export const CPCB_CATEGORIES = ['Good', 'Satisfactory', 'Moderate', 'Poor', 'Very poor', 'Severe'] as const

/** "Poor" starts at this index; from here the clinical plan adds an air-quality action. */
export const CPCB_POOR_FROM = 201
