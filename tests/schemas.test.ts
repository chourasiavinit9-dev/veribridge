import { describe, expect, it } from 'vitest'

import { CivicExtractSchema } from '@/lib/adapters/civic/civicExtractSchema'
import { ClinicalExtractSchema } from '@/lib/adapters/clinical/clinicalExtractSchema'
import { AnalyzeRequestSchema, PlanSchema, VerifyRequestSchema } from '@/lib/core/bridgeSchemas'

import { CIVIC_RUMOR, CLINICAL_EXTRACT, PNG_B64 } from './test-doubles'

const ok = (result: { success: boolean }) => result.success

describe('ClinicalExtractSchema (what Gemini must return for medical input)', () => {
  it('accepts a full extraction and an empty one', () => {
    expect(ok(ClinicalExtractSchema.safeParse(CLINICAL_EXTRACT))).toBe(true)
    const empty = {
      mediaText: '',
      ageYears: null,
      symptoms: [],
      medications: [],
      conditions: [],
      allergies: [],
      hasRespiratoryCondition: false,
    }
    expect(ok(ClinicalExtractSchema.safeParse(empty))).toBe(true)
  })

  it.each([
    ['an age above 120', { ageYears: 121 }],
    ['a fractional age', { ageYears: 7.5 }],
    ['a blank medicine name', { medications: [{ name: '  ', dose: null }] }],
    ['more than 20 symptoms', { symptoms: Array.from({ length: 21 }, (_, index) => `s${index}`) }],
    ['a missing field', { hasRespiratoryCondition: undefined }],
  ])('rejects %s', (_, change) => {
    expect(ok(ClinicalExtractSchema.safeParse({ ...CLINICAL_EXTRACT, ...change }))).toBe(false)
  })
})

describe('CivicExtractSchema (what Gemini must return for civic input)', () => {
  it('accepts a rumour with claims and nulls where nothing is known', () => {
    expect(ok(CivicExtractSchema.safeParse(CIVIC_RUMOR))).toBe(true)
    expect(ok(CivicExtractSchema.safeParse({ ...CIVIC_RUMOR, locationText: null, severity: null, claims: [] }))).toBe(
      true,
    )
  })

  it.each([
    ['an unknown incident kind', { incidentKind: 'alien' }],
    ['an unknown severity', { severity: 'extreme' }],
    ['more than 5 claims', { claims: ['a', 'b', 'c', 'd', 'e', 'f'] }],
    ['an empty summary', { summary: '' }],
  ])('rejects %s', (_, change) => {
    expect(ok(CivicExtractSchema.safeParse({ ...CIVIC_RUMOR, ...change }))).toBe(false)
  })
})

describe('AnalyzeRequestSchema coordinate and media edges', () => {
  it('accepts the coordinate limits and a photo with no text', () => {
    expect(ok(AnalyzeRequestSchema.safeParse({ adapter: 'civic', text: 'x', lat: -90, lon: 180 }))).toBe(true)
    expect(ok(AnalyzeRequestSchema.safeParse({ adapter: 'clinical', image: PNG_B64 }))).toBe(true)
  })

  it('rejects coordinates out of range and text over 6,000 characters', () => {
    expect(ok(AnalyzeRequestSchema.safeParse({ adapter: 'civic', text: 'x', lat: 90.1 }))).toBe(false)
    expect(ok(AnalyzeRequestSchema.safeParse({ adapter: 'civic', text: 'x', lon: -180.1 }))).toBe(false)
    expect(ok(AnalyzeRequestSchema.safeParse({ adapter: 'civic', text: 'x'.repeat(6001) }))).toBe(false)
  })
})

describe('VerifyRequestSchema', () => {
  it('accepts a packet and key within the limits', () => {
    expect(ok(VerifyRequestSchema.safeParse({ packet: 'VB1.a.b', publicKey: 'k' }))).toBe(true)
  })

  it.each([
    ['a missing key', { packet: 'VB1.a.b' }],
    ['an empty packet', { packet: '', publicKey: 'k' }],
    ['a packet over 4,000 characters', { packet: 'x'.repeat(4001), publicKey: 'k' }],
    ['a key over 400 characters', { packet: 'VB1.a.b', publicKey: 'k'.repeat(401) }],
  ])('rejects %s', (_, body) => {
    expect(ok(VerifyRequestSchema.safeParse(body))).toBe(false)
  })
})

describe('PlanSchema (the only shape a route may return)', () => {
  const plan = {
    adapter: 'clinical',
    status: 'act',
    headline: 'h',
    actions: [],
    evidence: [],
    gates: [],
    ledger: [],
    artifacts: {},
    disclaimer: 'd',
  }

  it('accepts a plan with only the required fields and empty lists', () => {
    expect(ok(PlanSchema.safeParse(plan))).toBe(true)
  })

  it('rejects an unknown status, a gate probability above 1 and an unknown action kind', () => {
    expect(ok(PlanSchema.safeParse({ ...plan, status: 'maybe' }))).toBe(false)
    expect(ok(PlanSchema.safeParse({ ...plan, gates: [{ name: 'g', probability: 1.2, confidence: 0.5 }] }))).toBe(false)
    const action = { id: 'a', kind: 'pray', label: 'l', detail: 'd', verified: true, evidenceIds: [] }
    expect(ok(PlanSchema.safeParse({ ...plan, actions: [action] }))).toBe(false)
  })
})
