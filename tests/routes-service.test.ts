import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AnalyzeResponseSchema, type Plan } from '@/lib/core/types'

import { CLINICAL_EXTRACT, CONFIDENT } from './helpers'

/** The analyze route wired to the real service and pipeline; only the Gemini SDK is replaced. */

const generateContent = vi.fn()
const createDecision = vi.fn()

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent }
    decisions = { create: createDecision }
  },
}))

const { POST } = await import('@/app/api/bridge/analyze/route')

let client = 0
async function analyze(text: string): Promise<{ status: number; plan: Plan; raw: string }> {
  client += 1
  const req = new NextRequest('http://localhost/api/bridge/analyze', {
    method: 'POST',
    body: JSON.stringify({ adapter: 'clinical', text }),
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `198.51.100.${client}` },
  })
  const response = await POST(req)
  const raw = await response.text()
  return { status: response.status, plan: AnalyzeResponseSchema.parse(JSON.parse(raw)).plan, raw }
}

const answers = Object.fromEntries(
  CONFIDENT.map((gate) => [gate.name, { type: 'noul', noul: gate.probability, confidence: gate.confidence }]),
)

beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', 'test-key')
  vi.stubEnv('GEMINI_MODEL', '')
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
  generateContent.mockReset()
  createDecision.mockReset()
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('POST /api/bridge/analyze with the real pipeline', () => {
  it('returns a verified plan when Gemini answers', async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify(CLINICAL_EXTRACT) })
    createDecision.mockResolvedValue({ answers })
    const { status, plan } = await analyze('Mom takes Ecosprin and Coumadin (route success)')
    expect(status).toBe(200)
    expect(plan.status).toBe('act')
    expect(plan.actions[0]?.label).toBe('Do not combine warfarin + aspirin until a pharmacist or doctor confirms')
  })

  it('answers 200 with an honest degraded plan, and no upstream error text, when every model fails', async () => {
    generateContent.mockRejectedValue(Object.assign(new Error('upstream secret detail'), { status: 503 }))
    createDecision.mockRejectedValue(new Error('upstream secret detail'))
    const { status, plan, raw } = await analyze('I feel a little dizzy (route ai failure)')
    expect(status).toBe(200)
    expect(plan.status).toBe('degraded')
    expect(plan.actions.map((action) => action.label)).toEqual(['If anyone is in danger, call 112'])
    expect(raw).not.toContain('upstream secret detail')
  })

  it('serves an identical repeat from the content-hash cache without calling Gemini again', async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify(CLINICAL_EXTRACT) })
    createDecision.mockResolvedValue({ answers })
    const first = await analyze('Ecosprin and Coumadin (route cache)')
    const second = await analyze('Ecosprin and Coumadin (route cache)')
    expect(second.plan.actions).toEqual(first.plan.actions)
    expect(generateContent).toHaveBeenCalledTimes(1)
    expect(createDecision).toHaveBeenCalledTimes(1)
  })
})
