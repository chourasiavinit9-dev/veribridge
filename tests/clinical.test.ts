import { describe, expect, it } from 'vitest'

import {
  airQualityUrl,
  categoryFor,
  computeAqi,
  fetchAqi,
  parseAirQuality,
  subIndex,
} from '@/lib/adapters/clinical/airQualityIndex'
import { clinicalFloor, EMERGENCY_RULES } from '@/lib/adapters/clinical/clinicalRules'
import { buildBundle, BundleSchema } from '@/lib/adapters/clinical/fhirBundle'
import { findInteractions, normaliseDrug } from '@/lib/adapters/clinical/matchMedicineInteractions'
import { createPacket, keyId, packetQrSvg, publicKeyB64, verifyPacket } from '@/lib/core/signedPacket'

import { CLINICAL_EXTRACT, NOW } from './test-doubles'

describe('CPCB AQI: index from pollutant concentrations', () => {
  it.each([
    ['pm25', 30, 50],
    ['pm25', 60, 100],
    ['pm25', 90, 200],
    ['pm25', 120, 300],
    ['pm25', 250, 400],
    ['pm10', 100, 100],
    ['no2', 80, 100],
    ['so2', 380, 200],
    ['o3', 168, 200],
    ['co', 2, 100],
  ] as const)('maps %s=%d to index %d at a category boundary', (pollutant, concentration, expected) => {
    expect(subIndex(pollutant, concentration)).toBe(expected)
  })

  it('interpolates linearly inside a band', () => {
    expect(subIndex('pm25', 45)).toBe(75)
    expect(subIndex('pm25', 0)).toBe(0)
  })

  it('caps values beyond the Very Poor band at 500', () => {
    expect(subIndex('pm25', 900)).toBe(500)
  })

  it('names categories from the index', () => {
    expect(categoryFor(40)).toBe('Good')
    expect(categoryFor(150)).toBe('Moderate')
    expect(categoryFor(250)).toBe('Poor')
    expect(categoryFor(450)).toBe('Severe')
  })

  it('uses the worst sub-index and reports the dominant pollutant', () => {
    expect(computeAqi({ pm25: 45, pm10: 60, no2: 10 })).toEqual({
      index: 75,
      category: 'Satisfactory',
      dominant: 'pm25',
    })
    expect(computeAqi({})).toBeUndefined()
  })
})

describe('CPCB AQI: Open-Meteo request and reply', () => {
  it('converts carbon monoxide from ug/m3 to mg/m3 and tolerates nulls', () => {
    const raw = {
      hourly: {
        pm10: [null],
        pm2_5: [null],
        nitrogen_dioxide: [null],
        sulphur_dioxide: [null],
        ozone: [null],
        carbon_monoxide: [2000],
      },
    }
    expect(parseAirQuality(raw)).toEqual({ co: 2 })
  })

  it('rejects malformed or empty air-quality responses', () => {
    expect(parseAirQuality({ nope: true })).toBeUndefined()
    const empty = {
      hourly: { pm10: [], pm2_5: [], nitrogen_dioxide: [], sulphur_dioxide: [], ozone: [], carbon_monoxide: [] },
    }
    expect(parseAirQuality(empty)).toBeUndefined()
  })

  it('builds an https URL with rounded coordinates and one forecast hour', () => {
    const url = airQualityUrl(28.65432, 77.31234)
    expect(url.startsWith('https://air-quality-api.open-meteo.com/')).toBe(true)
    expect(url).toContain('latitude=28.654')
    expect(url).toContain('forecast_hours=1')
  })

  it('returns undefined when the lookup has no usable data', async () => {
    expect(await fetchAqi(async () => ({}), 1, 1)).toBeUndefined()
  })
})

describe('drug interactions', () => {
  it('maps Indian brand names to the generic drug and leaves generics unchanged', () => {
    expect(normaliseDrug('Ecosprin 75')).toBe('aspirin')
    expect(normaliseDrug('Coumadin')).toBe('warfarin')
    expect(normaliseDrug('metformin')).toBe('metformin')
  })

  it('finds a contraindicated pair regardless of order or brand', () => {
    const found = findInteractions(['Viagra', 'GTN spray'])
    expect(found).toHaveLength(1)
    expect(found[0]?.severity).toBe('contraindicated')
  })

  it('reports each pair once and ignores duplicates and blanks', () => {
    expect(findInteractions(['aspirin', 'Ecosprin', 'warfarin', '  '])).toHaveLength(1)
  })

  it('reports no interaction for drugs the table does not pair', () => {
    expect(findInteractions(['paracetamol', 'metformin'])).toEqual([])
  })
})

describe('clinical emergency floor', () => {
  it.each([
    'He has chest pain since morning',
    'Her face is drooping and speech is slurred speech',
    'I cannot breathe properly',
    'The man collapsed in the market',
    'There is heavy bleeding from the leg',
    'Tongue is swelling after the injection',
    'I think she took too many tablets',
    'He is having a seizure',
    'I want to die',
  ])('fires for: %s', (text) => {
    const floor = clinicalFloor(text)
    expect(floor.emergency).toBe(true)
    expect(floor.actions[0]?.label).toContain('112')
  })

  it('adds the mental health line for self-harm only', () => {
    expect(clinicalFloor('I want to die').actions.map((action) => action.id)).toContain('floor-14416')
    expect(clinicalFloor('chest pain').actions.map((action) => action.id)).not.toContain('floor-14416')
  })

  it('raises no emergency for routine medication notes', () => {
    const floor = clinicalFloor('Takes metformin daily, mild cough for two days')
    expect(floor).toEqual({ emergency: false, reasons: [], actions: [] })
  })

  it('gives every emergency rule a unique id', () => {
    expect(new Set(EMERGENCY_RULES.map((rule) => rule.id)).size).toBe(EMERGENCY_RULES.length)
  })
})

describe('FHIR bundle', () => {
  it('builds a valid collection with medications, conditions and no identity', () => {
    const bundle = buildBundle({ ...CLINICAL_EXTRACT, allergies: ['penicillin'], symptoms: ['cough'] })
    expect(BundleSchema.safeParse(bundle).success).toBe(true)
    const types = bundle.entry.map((entry) => entry.resource.resourceType)
    expect(types).toEqual([
      'Condition',
      'Condition',
      'MedicationStatement',
      'MedicationStatement',
      'AllergyIntolerance',
    ])
    expect(JSON.stringify(bundle)).not.toMatch(/"name"|identifier/)
  })

  it('leaves out the dosage when the person did not state one', () => {
    const med = buildBundle(CLINICAL_EXTRACT)
      .entry.map((entry) => entry.resource)
      .find(
        (resource) =>
          resource.resourceType === 'MedicationStatement' && resource.medicationCodeableConcept.text === 'Coumadin',
      )
    expect(med && 'dosage' in med).toBe(false)
  })

  it('rejects a FHIR bundle with an invalid structure', () => {
    expect(
      BundleSchema.safeParse({
        resourceType: 'Bundle',
        type: 'collection',
        entry: [{ resource: { resourceType: 'Condition' } }],
      }).success,
    ).toBe(false)
  })
})

describe('signed packet', () => {
  const data = { bundle: buildBundle(CLINICAL_EXTRACT) }

  it('round-trips and carries the issue time and key id', () => {
    const packet = createPacket(data, NOW)
    const payload = verifyPacket(packet, publicKeyB64())
    expect(payload?.iat).toBe(NOW.toISOString())
    expect(payload?.kid).toBe(keyId())
  })

  it('rejects a packet whose payload was altered', () => {
    const [prefix, body = '', signature] = createPacket(data, NOW).split('.')
    const flipped = body[10] === 'A' ? 'B' : 'A'
    const altered = `${prefix}.${body.slice(0, 10)}${flipped}${body.slice(11)}.${signature}`
    expect(verifyPacket(altered, publicKeyB64())).toBeUndefined()
  })

  it('rejects a wrong key, a malformed packet and a bad key string', () => {
    const packet = createPacket(data, NOW)
    expect(verifyPacket(packet, 'AAAA')).toBeUndefined()
    expect(verifyPacket('not-a-packet', publicKeyB64())).toBeUndefined()
    expect(verifyPacket(`${packet}.extra`, publicKeyB64())).toBeUndefined()
    expect(verifyPacket(`XX.${packet.slice(4)}`, publicKeyB64())).toBeUndefined()
  })

  it('renders an SVG QR code and skips oversized packets', async () => {
    expect(await packetQrSvg(createPacket(data, NOW))).toContain('<svg')
    expect(await packetQrSvg('x'.repeat(5000))).toBeUndefined()
  })
})
