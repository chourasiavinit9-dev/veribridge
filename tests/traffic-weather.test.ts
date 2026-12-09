import { describe, expect, it, vi } from 'vitest'

import { adviceFor } from '@/lib/adapters/civic/buildCivicPlan'
import type { CivicExtract } from '@/lib/adapters/civic/civicExtractSchema'
import { CIVIC_RULES, civicFloor } from '@/lib/adapters/civic/civicRules'
import {
  checkWeather,
  floodEvidence,
  heatEvidence,
  parseDailyWeather,
  weatherUrl,
} from '@/lib/adapters/civic/weatherThresholdCheck'
import { clinicalFloor } from '@/lib/adapters/clinical/clinicalRules'
import { getAdapter } from '@/lib/core/adapterRegistry'
import { Pipeline } from '@/lib/core/analysisPipeline'

import { CIVIC_CONFIDENT, fakeProviders } from './test-doubles'

const civic = getAdapter('civic')
const report = (overrides: Partial<CivicExtract>): CivicExtract => ({
  mediaText: '',
  incidentKind: 'traffic',
  summary: 'Traffic jam on NH48 near Manesar.',
  locationText: 'NH48, Manesar',
  severity: 'medium',
  claims: [],
  ...overrides,
})

describe('IMD weather thresholds', () => {
  it('flags heavy rain from 64.5 mm and not below', () => {
    expect(floodEvidence({ maxRainMm: 64.5, maxTempC: 30 }).corroborates).toBe(true)
    expect(floodEvidence({ maxRainMm: 64.4, maxTempC: 30 }).corroborates).toBe(false)
  })

  it('grades heat against the 40 °C plains baseline and the 45 °C heat-wave level', () => {
    expect(heatEvidence({ maxRainMm: 0, maxTempC: 46 }).title).toContain('heat-wave level')
    expect(heatEvidence({ maxRainMm: 0, maxTempC: 41 }).title).toContain('40 °C plains baseline')
    expect(heatEvidence({ maxRainMm: 0, maxTempC: 35 })).toMatchObject({ corroborates: false })
    expect(heatEvidence({ maxRainMm: 0, maxTempC: 41 }).detail).toMatch(/not an IMD declaration/)
  })

  it('parses yesterday and today, ignoring nulls, and rejects bad shapes', () => {
    expect(parseDailyWeather({ daily: { precipitation_sum: [null, 12], temperature_2m_max: [41, 43] } })).toEqual({
      maxRainMm: 12,
      maxTempC: 43,
    })
    expect(parseDailyWeather({ daily: { precipitation_sum: [null], temperature_2m_max: [null] } })).toBeUndefined()
    expect(parseDailyWeather({ nope: 1 })).toBeUndefined()
  })

  it('asks Open-Meteo over https for one past day and today', () => {
    const url = weatherUrl(12.97912, 80.2201)
    expect(url.startsWith('https://api.open-meteo.com/')).toBe(true)
    expect(url).toContain('past_days=1')
    expect(url).toContain('latitude=12.979')
  })

  it('marks unreadable data and failed lookups as unverified', async () => {
    expect((await checkWeather(async () => ({}), 'heat', 1, 1)).verified).toBe(false)
    const failing = vi.fn(async () => {
      throw new Error('down')
    })
    expect((await checkWeather(failing, 'flood', 1, 1)).verified).toBe(false)
  })
})

describe('road and heat emergency rules', () => {
  it('fires on an accident with injured people and adds Good Samaritan guidance', () => {
    const floor = civicFloor('Truck overturned on NH48, two bikers injured and bleeding')
    expect(floor.emergency).toBe(true)
    expect(floor.actions.map((action) => action.id)).toEqual(['floor-112', 'floor-good-samaritan'])
    expect(floor.actions[1]?.detail).toContain('134A')
  })

  it('does not fire for a plain traffic jam', () => {
    expect(civicFloor('Heavy traffic jam near Silk Board, moving slowly').emergency).toBe(false)
  })

  it('fires on heatstroke in both adapters', () => {
    expect(civicFloor('A labourer collapsed in the heat at the site').emergency).toBe(true)
    expect(clinicalFloor('Grandma may have heatstroke, very confused').emergency).toBe(true)
  })

  it('gives every civic rule a distinct reason', () => {
    expect(new Set(CIVIC_RULES.map((rule) => rule.reason)).size).toBe(CIVIC_RULES.length)
  })
})

describe('traffic, heat and flood plans', () => {
  it('gives route advice and an Open311 road report for a traffic jam', async () => {
    const plan = await new Pipeline(fakeProviders({ extraction: report({}), gates: CIVIC_CONFIDENT })).run(civic, {
      adapter: 'civic',
      text: 'jam on NH48',
    })
    expect(plan.actions.map((action) => action.id)).toEqual(['advice-traffic', 'act-report'])
    expect(JSON.parse(plan.artifacts.open311 ?? '{}')).toMatchObject({ service_code: 'traffic' })
  })

  it('treats extreme heat as a hazard with a CAP draft corroborated by temperature', async () => {
    const fetchJson = vi.fn(async () => ({ daily: { precipitation_sum: [0, 0], temperature_2m_max: [45.6, 46.1] } }))
    const extraction = report({
      incidentKind: 'heat',
      summary: 'Extreme heat in Banda, workers fainting.',
      severity: 'high',
    })
    const plan = await new Pipeline(fakeProviders({ extraction, gates: CIVIC_CONFIDENT, fetchJson })).run(civic, {
      adapter: 'civic',
      text: 'very hot',
      lat: 25.48,
      lon: 80.33,
    })
    expect(plan.actions[0]?.id).toBe('advice-heat')
    expect(plan.artifacts.capXml).toContain('<category>Met</category>')
    expect(plan.artifacts.capXml).toContain('<certainty>Likely</certainty>')
  })

  it('keeps CAP certainty at Possible when the weather does not support a flood report', async () => {
    const fetchJson = vi.fn(async () => ({ daily: { precipitation_sum: [2, 0], temperature_2m_max: [30, 31] } }))
    const extraction = report({ incidentKind: 'flood', summary: 'Flooding in Sector 9.' })
    const plan = await new Pipeline(fakeProviders({ extraction, gates: CIVIC_CONFIDENT, fetchJson })).run(civic, {
      adapter: 'civic',
      text: 'flood',
      lat: 28.5,
      lon: 77.3,
    })
    expect(plan.artifacts.capXml).toContain('<certainty>Possible</certainty>')
    expect(plan.evidence.find((item) => item.id === 'weather')?.title).toMatch(/no heavy rain/i)
  })

  it('has fixed advice for each hazard type and none for a pothole', () => {
    for (const kind of ['flood', 'heat', 'traffic', 'accident', 'fire', 'earthquake'] as const)
      expect(adviceFor(kind)).toHaveLength(1)
    expect(adviceFor('pothole')).toEqual([])
  })
})
