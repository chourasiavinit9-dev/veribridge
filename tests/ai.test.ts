import { generateKeyPairSync } from 'node:crypto'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { ClinicalExtractSchema } from '@/lib/adapters/clinical/clinicalExtractSchema'
import { AiUnavailableError, type GateQuestion } from '@/lib/ai/aiProviders'
import { fenceUserInput } from '@/lib/ai/promptSanitizing'
import { Pipeline } from '@/lib/core/analysisPipeline'

import { callArg, CLINICAL_EXTRACT, fakeProviders, geminiSdk, ModelCallSchema } from './test-doubles'

/** Shapes of the recorded Gemini SDK calls these tests inspect. */
const TextCallSchema = z.object({
  model: z.string(),
  contents: z.array(z.object({ parts: z.array(z.object({ text: z.string() })) })),
  config: z.object({
    responseMimeType: z.string(),
    responseJsonSchema: z.record(z.string(), z.unknown()),
    abortSignal: z.instanceof(AbortSignal),
  }),
})
const PartsCallSchema = z.object({ contents: z.array(z.object({ parts: z.array(z.unknown()) })) })

vi.mock('@google/genai', async () => ({ GoogleGenAI: (await import('./test-doubles')).FakeGoogleGenAI }))

const { generateContent, createDecision } = geminiSdk

beforeEach(() => {
  generateContent.mockReset()
  createDecision.mockReset()
  vi.stubEnv('GEMINI_API_KEY', 'test-key')
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('geminiExtractor', () => {
  it('sends fenced input, the Zod-derived schema and a timeout, and returns the model text', async () => {
    generateContent.mockResolvedValue({ text: '{"ok":true}' })
    const { geminiExtractor } = await import('@/lib/ai/geminiExtraction')
    const result = await geminiExtractor.extract({
      text: 'aspirin',
      media: [],
      instructions: 'extract',
      schema: ClinicalExtractSchema,
    })
    expect(result).toBe('{"ok":true}')
    const call = callArg(generateContent, TextCallSchema)
    expect(call.model).toBe('gemini-3.8-flash')
    expect(call.contents[0]?.parts[0]?.text).toBe(fenceUserInput('aspirin'))
    expect(call.config.responseMimeType).toBe('application/json')
    expect(call.config.responseJsonSchema).not.toHaveProperty('$schema')
    expect(call.config.abortSignal).toBeInstanceOf(AbortSignal)
  })

  it('honours GEMINI_MODEL but falls back when it is blank', async () => {
    generateContent.mockResolvedValue({ text: '{}' })
    const { geminiExtractor } = await import('@/lib/ai/geminiExtraction')
    const request = { text: 'x', media: [], instructions: 'i', schema: ClinicalExtractSchema }
    vi.stubEnv('GEMINI_MODEL', 'custom-model')
    await geminiExtractor.extract(request)
    vi.stubEnv('GEMINI_MODEL', '   ')
    await geminiExtractor.extract(request)
    const models = generateContent.mock.calls.map((_, index) => callArg(generateContent, ModelCallSchema, index).model)
    expect(models).toEqual(['custom-model', 'gemini-3.8-flash'])
  })

  it('fails with AiUnavailableError for an empty response or a missing key', async () => {
    const { geminiExtractor } = await import('@/lib/ai/geminiExtraction')
    const request = { text: 'x', media: [], instructions: 'i', schema: ClinicalExtractSchema }
    generateContent.mockResolvedValue({ text: '' })
    await expect(geminiExtractor.extract(request)).rejects.toBeInstanceOf(AiUnavailableError)
    vi.stubEnv('GEMINI_API_KEY', '')
    await expect(geminiExtractor.extract(request)).rejects.toBeInstanceOf(AiUnavailableError)
  })
})

describe('geminiDecider', () => {
  const questions: GateQuestion[] = [
    { name: 'injection', instructions: 'q', trueDescription: 't', falseDescription: 'f' },
  ]

  it('sends noul questions to gemini-decision-1 on v1beta and maps the answers', async () => {
    createDecision.mockResolvedValue({ answers: { injection: { type: 'noul', noul: 0.8, confidence: 0.9 } } })
    const { geminiDecider } = await import('@/lib/ai/geminiDecisions')
    const answers = await geminiDecider.decide('hello', questions, [])
    expect(answers).toEqual([{ name: 'injection', probability: 0.8, confidence: 0.9 }])
    expect(createDecision.mock.calls[0]?.[0]).toMatchObject({
      model: 'gemini-decision-1',
      api_version: 'v1beta',
      input: [{ type: 'text', text: fenceUserInput('hello') }],
      questions: { injection: { type: 'noul', criteria: { true_description: 't', false_description: 'f' } } },
    })
  })

  it('propagates an unexpected response as a failure', async () => {
    createDecision.mockResolvedValue({ unexpected: true })
    const { geminiDecider } = await import('@/lib/ai/geminiDecisions')
    await expect(geminiDecider.decide('hello', questions, [])).rejects.toBeInstanceOf(AiUnavailableError)
  })
})

describe('multimodal input', () => {
  const photo = { kind: 'image' as const, mimeType: 'image/png', data: 'iVBORw0KGgo=' }
  const voice = { kind: 'audio' as const, mimeType: 'audio/ogg', data: 'T2dnUw==' }

  it('sends photos and voice notes to Gemini as inline data after the fenced text', async () => {
    generateContent.mockResolvedValue({ text: '{}' })
    const { geminiExtractor } = await import('@/lib/ai/geminiExtraction')
    await geminiExtractor.extract({ text: '', media: [photo, voice], instructions: 'i', schema: ClinicalExtractSchema })
    const parts = callArg(generateContent, PartsCallSchema).contents[0]?.parts
    expect(parts).toEqual([
      { text: fenceUserInput('') },
      { inlineData: { mimeType: 'image/png', data: photo.data } },
      { inlineData: { mimeType: 'audio/ogg', data: voice.data } },
    ])
    expect(fenceUserInput('')).toContain('analyse the attached photo or voice note')
  })

  it('gives the Decisions gates the same photo and voice note as typed content blocks', async () => {
    createDecision.mockResolvedValue({ answers: { injection: { type: 'noul', noul: 0.1, confidence: 0.9 } } })
    const { geminiDecider } = await import('@/lib/ai/geminiDecisions')
    await geminiDecider.decide(
      'help',
      [{ name: 'injection', instructions: 'q', trueDescription: 't', falseDescription: 'f' }],
      [photo, voice],
    )
    expect(callArg(createDecision, z.object({ input: z.unknown() })).input).toEqual([
      { type: 'text', text: fenceUserInput('help') },
      { type: 'image', data: photo.data, mime_type: 'image/png' },
      { type: 'audio', data: voice.data, mime_type: 'audio/ogg' },
    ])
  })
})

describe('fetchJson', () => {
  it('refuses non-https URLs and hosts outside the allow-list before sending anything', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const { fetchJson } = await import('@/lib/ai/publicDataLookup')
    await expect(fetchJson('http://example.com')).rejects.toThrow(/https/)
    await expect(fetchJson('https://example.com/data')).rejects.toThrow(/example\.com is not allowed/)
    await expect(fetchJson('https://api.open-meteo.com.evil.test/v1')).rejects.toThrow(/not allowed/)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('reports a non-OK status from an allowed host', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('x', { status: 503 })),
    )
    const { fetchJson } = await import('@/lib/ai/publicDataLookup')
    await expect(fetchJson('https://earthquake.usgs.gov/feed')).rejects.toThrow(/503/)
  })

  it('returns parsed JSON and sends a timeout signal', async () => {
    const fetchMock = vi.fn(async () => new Response('{"a":1}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { fetchJson } = await import('@/lib/ai/publicDataLookup')
    expect(await fetchJson('https://api.open-meteo.com/v1/forecast')).toEqual({ a: 1 })
    const init = callArg(fetchMock, z.object({ signal: z.instanceof(AbortSignal) }), 0, 1)
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })
})

describe('service', () => {
  it('routes a request to the adapter named in it', async () => {
    const { analyze } = await import('@/lib/core/bridgeService')
    const pipeline = new Pipeline(fakeProviders({ extraction: CLINICAL_EXTRACT }))
    const plan = await analyze({ adapter: 'clinical', text: 'Ecosprin and Coumadin' }, pipeline)
    expect(plan.adapter).toBe('clinical')
  })
})

describe('configured signing key', () => {
  it('uses PACKET_SIGNING_KEY_B64 so signatures survive restarts', async () => {
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    vi.stubEnv('PACKET_SIGNING_KEY_B64', privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'))
    vi.resetModules()
    const first = await import('@/lib/core/signedPacket')
    const packet = first.createPacket({ a: 1 }, new Date('2026-12-06T10:00:00Z'))
    expect(first.signingKeys().ephemeral).toBe(false)
    vi.resetModules()
    const second = await import('@/lib/core/signedPacket')
    expect(second.verifyPacket(packet, second.publicKeyB64())).toMatchObject({ v: 1, data: { a: 1 } })
  })
})

describe('logger', () => {
  it('writes structured JSON and describes errors without throwing on non-Error values', async () => {
    const out = vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
    const err = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    const { logger } = await import('@/lib/logger')
    logger.info('hello', { a: 1 })
    logger.error('bad', { error: 'just a string' })
    logger.error('bad2')
    expect(String(out.mock.calls[0]?.[0])).toContain('"event":"hello"')
    expect(String(err.mock.calls[0]?.[0])).toContain('unknown error')
    out.mockRestore()
    err.mockRestore()
  })
})
