import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { clinicalAdapter } from '@/lib/adapters/clinical/clinicalAdapter'
import { geminiExtractor } from '@/lib/ai/geminiExtraction'
import { isTransient, modelChain } from '@/lib/ai/modelFallback'
import { Pipeline } from '@/lib/core/analysisPipeline'
import { SAFETY_NET_ACTION } from '@/lib/core/emergencyFloor'

import { callArg, CLINICAL_EXTRACT, fakeProviders, geminiSdk, ModelCallSchema } from './test-doubles'

vi.mock('@google/genai', async () => ({ GoogleGenAI: (await import('./test-doubles')).FakeGoogleGenAI }))

const { generateContent } = geminiSdk

const httpError = (status: number) => Object.assign(new Error(`upstream detail ${status}`), { status })
const request = { text: 'x', media: [], instructions: 'i', schema: clinicalAdapter.extractionSchema }
const modelsCalled = () =>
  generateContent.mock.calls.map((_, index) => callArg(generateContent, ModelCallSchema, index).model)
const run = (text: string) =>
  new Pipeline({ ...fakeProviders(), extractor: geminiExtractor }).run(clinicalAdapter, { adapter: 'clinical', text })

beforeEach(() => {
  generateContent.mockReset()
  vi.stubEnv('GEMINI_API_KEY', 'test-key')
  vi.stubEnv('GEMINI_MODEL', '')
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('model fallback', () => {
  it('orders GEMINI_MODEL first and always keeps a second, different model', () => {
    expect(modelChain('custom')).toEqual(['custom', 'gemini-3.5-flash-lite'])
    expect(modelChain('')).toEqual(['gemini-3.8-flash', 'gemini-3.5-flash-lite'])
    expect(modelChain('gemini-3.5-flash-lite')).toEqual(['gemini-3.5-flash-lite', 'gemini-3.8-flash'])
  })

  it('does not treat an error whose status is a string such as "503" as transient', () => {
    expect(isTransient(Object.assign(new Error('odd upstream'), { status: '503' }))).toBe(false)
  })

  it('treats overload, rate limit, timeout and network failure as transient, and nothing else', () => {
    const timeout = Object.assign(new Error('t'), { name: 'TimeoutError' })
    expect([httpError(503), httpError(429), timeout, new TypeError('fetch failed')].map(isTransient)).toEqual([
      true,
      true,
      true,
      true,
    ])
    expect([httpError(400), httpError(403), new Error('bad reply'), 'text', null].map(isTransient)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ])
  })

  it('makes a single call when the first model answers', async () => {
    generateContent.mockResolvedValue({ text: '{}' })
    await geminiExtractor.extract(request)
    expect(modelsCalled()).toEqual(['gemini-3.8-flash'])
  })

  it('retries once on 503 and then succeeds on the fallback model', async () => {
    generateContent
      .mockRejectedValueOnce(httpError(503))
      .mockRejectedValueOnce(httpError(503))
      .mockResolvedValue({ text: JSON.stringify(CLINICAL_EXTRACT) })
    const plan = await run('Ecosprin and Coumadin')
    expect(plan.status).toBe('act')
    expect(modelsCalled()).toEqual(['gemini-3.8-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'])
  })

  it('stays degraded with the 112 safety net when every model fails, exposing no error text', async () => {
    generateContent.mockRejectedValue(httpError(503))
    const plan = await run('I have a mild cough')
    expect(plan.status).toBe('degraded')
    expect(plan.actions).toEqual([SAFETY_NET_ACTION])
    expect(JSON.stringify(plan)).not.toContain('upstream detail')
    expect(generateContent).toHaveBeenCalledTimes(4)
  })

  it('does not retry or fall back on a non-transient error', async () => {
    generateContent.mockRejectedValue(httpError(400))
    await expect(geminiExtractor.extract(request)).rejects.toThrow('upstream detail 400')
    expect(generateContent).toHaveBeenCalledTimes(1)
  })

  it('does not call the model again when the reply fails schema validation', async () => {
    generateContent.mockResolvedValue({ text: '{"unexpected":true}' })
    const plan = await run('I have a mild cough')
    expect(plan.status).toBe('degraded')
    expect(generateContent).toHaveBeenCalledTimes(1)
  })
})
