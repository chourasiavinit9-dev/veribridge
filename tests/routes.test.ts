import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createPacket, publicKeyB64 } from '@/lib/adapters/clinical/packet'
import type { Plan } from '@/lib/core/types'

import { NOW } from './helpers'

const analyzeMock = vi.fn()
vi.mock('@/lib/core/service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/core/service')>()),
  analyze: (...args: unknown[]) => analyzeMock(...args),
}))

const { POST: analyzePost } = await import('@/app/api/bridge/analyze/route')
const { POST: verifyPost } = await import('@/app/api/packet/verify/route')
const { GET: adaptersGet } = await import('@/app/api/adapters/route')
const { GET: healthGet } = await import('@/app/api/health/route')

const PLAN: Plan = {
  adapter: 'clinical',
  status: 'act',
  headline: 'ok',
  actions: [],
  evidence: [],
  gates: [],
  ledger: [],
  artifacts: {},
  disclaimer: 'd',
}

let counter = 0
function post(body: unknown, headers: Record<string, string> = { 'content-type': 'application/json' }): NextRequest {
  counter += 1
  const raw = typeof body === 'string' ? body : JSON.stringify(body)
  return new NextRequest('http://localhost/api/x', {
    method: 'POST',
    body: raw,
    headers: { ...headers, 'x-forwarded-for': `10.0.0.${counter}` },
  })
}

beforeEach(() => {
  analyzeMock.mockReset()
})

describe('POST /api/bridge/analyze', () => {
  it('returns the validated plan and a request id', async () => {
    analyzeMock.mockResolvedValue(PLAN)
    const response = await analyzePost(post({ adapter: 'clinical', text: 'hello' }))
    const json = (await response.json()) as { plan: Plan; requestId: string }
    expect(response.status).toBe(200)
    expect(json.plan.headline).toBe('ok')
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(response.headers.get('x-request-id')).toBe(json.requestId)
  })

  it('returns 400 with field paths for invalid input and never calls the service', async () => {
    const response = await analyzePost(post({ adapter: 'clinical', text: '' }))
    const json = (await response.json()) as { error: string; issues: Array<{ path: string[] }> }
    expect(response.status).toBe(400)
    expect(json.error).toBe('validation_failed')
    expect(json.issues[0]?.path).toEqual(['text'])
    expect(analyzeMock).not.toHaveBeenCalled()
  })

  it('returns 400 for malformed JSON and 415 for the wrong content type', async () => {
    expect((await analyzePost(post('{not json'))).status).toBe(400)
    expect((await analyzePost(post('x', { 'content-type': 'text/plain' }))).status).toBe(415)
  })

  it('returns 413 for an oversized body', async () => {
    const response = await analyzePost(post({ adapter: 'clinical', text: 'x'.repeat(13 * 1024 * 1024) }))
    expect(response.status).toBe(413)
  })

  it('returns a generic 500 that leaks no internal detail', async () => {
    analyzeMock.mockImplementation(async () => {
      throw new Error('secret-internal-detail at /srv/app')
    })
    const response = await analyzePost(post({ adapter: 'clinical', text: 'hello' }))
    const text = await response.text()
    expect(response.status).toBe(500)
    expect(text).not.toContain('secret-internal-detail')
    expect(JSON.parse(text)).toMatchObject({ error: 'internal_error' })
  })

  it('returns 500 rather than a malformed plan when the service output fails validation', async () => {
    analyzeMock.mockResolvedValue({ ...PLAN, status: 'bogus' })
    expect((await analyzePost(post({ adapter: 'clinical', text: 'hello' }))).status).toBe(500)
  })

  it('rate limits one client after 20 requests per minute', async () => {
    analyzeMock.mockResolvedValue(PLAN)
    const statuses: number[] = []
    for (let index = 0; index < 22; index += 1) {
      const request = new NextRequest('http://localhost/api/x', {
        method: 'POST',
        body: JSON.stringify({ adapter: 'clinical', text: 'hello' }),
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9' },
      })
      statuses.push((await analyzePost(request)).status)
    }
    expect(statuses.slice(0, 20).every((status) => status === 200)).toBe(true)
    expect(statuses.slice(20)).toEqual([429, 429])
  })
})

describe('POST /api/packet/verify', () => {
  it('confirms a genuine packet and rejects a tampered one', async () => {
    const packet = createPacket({ a: 1 }, NOW)
    const good = (await (await verifyPost(post({ packet, publicKey: publicKeyB64() }))).json()) as {
      valid: boolean
      issuedAt: string
    }
    expect(good).toMatchObject({ valid: true, issuedAt: NOW.toISOString() })
    const bad = (await (await verifyPost(post({ packet: `${packet}x`, publicKey: publicKeyB64() }))).json()) as {
      valid: boolean
    }
    expect(bad.valid).toBe(false)
  })

  it('validates its input', async () => {
    expect((await verifyPost(post({ packet: '' }))).status).toBe(400)
  })
})

describe('GET routes', () => {
  it('lists adapters and reports health', async () => {
    const adapters = (await adaptersGet().json()) as { adapters: Array<{ id: string }> }
    expect(adapters.adapters.map((adapter) => adapter.id)).toEqual(['clinical', 'civic'])
    expect(await healthGet().json()).toEqual({ status: 'ok' })
  })
})
