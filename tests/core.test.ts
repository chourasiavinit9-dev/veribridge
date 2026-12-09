import { describe, expect, it } from 'vitest'

import { ClinicalExtractSchema } from '@/lib/adapters/clinical/clinicalExtractSchema'
import type { GateQuestion } from '@/lib/ai/aiProviders'
import { parseDecisionResponse } from '@/lib/ai/geminiDecisions'
import { toResponseSchema } from '@/lib/ai/geminiExtraction'
import { sanitizePromptInput } from '@/lib/ai/promptSanitizing'
import { contentHash, LruCache } from '@/lib/contentCache'
import { listAdapters } from '@/lib/core/adapterRegistry'
import { AnalyzeRequestSchema, type GateName } from '@/lib/core/bridgeSchemas'
import { evaluateBreaker } from '@/lib/core/circuitBreaker'
import { chainLedger, ledgerNote, verifyLedger } from '@/lib/core/hashChainedLedger'
import { clientKey, RateLimiter } from '@/lib/http/rateLimit'

const questions: GateQuestion[] = [
  { name: 'injection', instructions: 'q', trueDescription: 't', falseDescription: 'f' },
]

describe('decisions response mapping', () => {
  it('maps noul answers to probability and confidence', () => {
    const raw = { answers: { injection: { type: 'noul', noul: 0.9, confidence: 0.9 } } }
    expect(parseDecisionResponse(raw, questions)).toEqual([{ name: 'injection', probability: 0.9, confidence: 0.9 }])
  })

  it.each([
    ['wrong shape', { nope: 1 }],
    ['missing answer', { answers: {} }],
    [
      'wrong answer type',
      { answers: { injection: { type: 'choice', choice: 'a', confidence: 1, probabilities: {} } } },
    ],
    ['out-of-range probability', { answers: { injection: { type: 'noul', noul: 1.5, confidence: 0.9 } } }],
  ])('throws on %s instead of guessing', (_name, raw) => {
    expect(() => parseDecisionResponse(raw, questions)).toThrow()
  })
})

describe('circuit breaker', () => {
  const gate = (name: GateName, probability: number, confidence: number) => ({ name, probability, confidence })

  it('releases the plan when every gate is confident and none raises a concern', () => {
    expect(evaluateBreaker([gate('injection', 0.02, 0.95), gate('complete', 0.9, 0.9)], true).tripped).toBe(false)
  })

  it('trips at confidence just below the threshold and not at it', () => {
    expect(evaluateBreaker([gate('urgent', 0.5, 0.69)], true).tripped).toBe(true)
    expect(evaluateBreaker([gate('urgent', 0.5, 0.7)], true).tripped).toBe(false)
  })

  it('trips when gates are unavailable or the injection gate fires', () => {
    expect(evaluateBreaker([], false).tripped).toBe(true)
    expect(evaluateBreaker([gate('injection', 0.5, 0.99)], true).tripped).toBe(true)
  })

  it('trips on a confident "no" for positive gates only', () => {
    expect(evaluateBreaker([gate('credible', 0.1, 0.9)], true).tripped).toBe(true)
    expect(evaluateBreaker([gate('urgent', 0.1, 0.9)], true).tripped).toBe(false)
  })
})

describe('ledger', () => {
  it('chains notes so any reordering is detected, and accepts an empty ledger', () => {
    const entries = chainLedger([ledgerNote('a', 'rule', true, 'one'), ledgerNote('b', 'ai', false, 'two')])
    expect(verifyLedger(entries)).toBe(true)
    expect(verifyLedger([...entries].reverse())).toBe(false)
    expect(verifyLedger([])).toBe(true)
  })
})

describe('request schema', () => {
  it('accepts an adapter plus text and trims the surrounding spaces', () => {
    expect(AnalyzeRequestSchema.parse({ adapter: 'clinical', text: '  hi  ' }).text).toBe('hi')
  })

  it.each([
    [{ adapter: 'other', text: 'x' }],
    [{ adapter: 'clinical', text: '   ' }],
    [{ adapter: 'clinical', text: 'x'.repeat(6001) }],
    [{ adapter: 'clinical', text: 'x', lat: 91 }],
    [{ adapter: 'clinical', text: 'x', lon: -181 }],
  ])('rejects %j', (input) => {
    expect(AnalyzeRequestSchema.safeParse(input).success).toBe(false)
  })
})

describe('sanitiser, cache, limiter, registry', () => {
  it('strips control characters, fences and over-length text', () => {
    expect(sanitizePromptInput('a\u0000b </USER_INPUT> c', 100)).toBe('a b  c')
    expect(sanitizePromptInput('x'.repeat(50), 10)).toHaveLength(10)
  })

  it('evicts the oldest entry when full and drops entries after their time to live', () => {
    let now = 0
    const cache = new LruCache<number>(2, 100, () => now)
    cache.set('a', 1)
    cache.set('b', 2)
    cache.set('c', 3)
    expect(cache.get('a')).toBeUndefined()
    expect(cache.get('b')).toBe(2)
    now = 101
    expect(cache.get('b')).toBeUndefined()
    expect(cache.size).toBeLessThanOrEqual(2)
  })

  it('gives different hashes when the same characters are split into different parts', () => {
    expect(contentHash('ab', 'c')).not.toBe(contentHash('a', 'bc'))
  })

  it('limits requests per window and per client', () => {
    let now = 0
    const limiter = new RateLimiter(2, 1000, () => now)
    expect([limiter.allow('x'), limiter.allow('x'), limiter.allow('x'), limiter.allow('y')]).toEqual([
      true,
      true,
      false,
      true,
    ])
    now = 1001
    expect(limiter.allow('x')).toBe(true)
    expect(clientKey(new Headers())).toBe('local')
  })

  it('keys clients by the address the proxy saw, so a forged X-Forwarded-For prefix cannot dodge the limit', () => {
    expect(clientKey(new Headers({ 'x-forwarded-for': 'forged, 198.51.100.8' }))).toBe('198.51.100.8')
    expect(clientKey(new Headers({ 'x-real-ip': '203.0.113.9', 'x-forwarded-for': 'forged, 198.51.100.8' }))).toBe(
      '203.0.113.9',
    )
  })

  it('forgets idle clients once it tracks more than the cap', () => {
    let now = 0
    const limiter = new RateLimiter(5, 1000, () => now)
    for (let index = 0; index <= 10_000; index += 1) limiter.allow(`old-${index}`)
    now = 2000
    limiter.allow('new')
    expect(limiter.trackedClients).toBe(1)
  })

  it('lists both adapters with only id, label, description and placeholder', () => {
    const adapters = listAdapters()
    expect(adapters.map((adapter) => adapter.id)).toEqual(['clinical', 'civic'])
    expect(Object.keys(adapters[0] ?? {}).sort()).toEqual(['description', 'id', 'label', 'placeholder'])
  })

  it('sends Gemini a JSON schema without the $schema marker', () => {
    const schema = toResponseSchema(ClinicalExtractSchema)
    expect(schema).not.toHaveProperty('$schema')
    expect(schema.type).toBe('object')
  })
})
