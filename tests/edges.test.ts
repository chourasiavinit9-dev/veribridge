import { generateKeyPairSync, randomBytes, sign } from 'node:crypto'

import { deflateSync, strToU8 } from 'fflate'
import { NextRequest, NextResponse } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { evidenceFromFactCheck } from '@/lib/adapters/civic/verifyCivicReport'
import { evidenceFromFeed } from '@/lib/adapters/civic/weatherThresholdCheck'
import { clinicalActions } from '@/lib/adapters/clinical/buildClinicalPlan'
import { parseAirQuality } from '@/lib/adapters/clinical/verifyClinicalInput'
import { withModelFallback } from '@/lib/ai/modelFallback'
import { readAttachmentFile } from '@/lib/client/readAttachmentFile'
import { LruCache } from '@/lib/contentCache'
import { getAdapter } from '@/lib/core/adapterRegistry'
import { Pipeline } from '@/lib/core/analysisPipeline'
import type { Evidence } from '@/lib/core/bridgeSchemas'
import { detectMedia } from '@/lib/core/mediaValidation'
import { publicKeyB64, signingKeys, verifyPacket } from '@/lib/core/signedPacket'
import { secureRoute } from '@/lib/http/secureRoute'

import { CIVIC_CONFIDENT, CIVIC_POTHOLE, CLINICAL_EXTRACT, fakeProviders, SMOGGY_AIR } from './test-doubles'

const clinical = getAdapter('clinical')
const request = { adapter: 'clinical' as const, text: 'meds list' }
afterEach(() => vi.restoreAllMocks())

describe('public-data parsing edges', () => {
  it('treats a claim or review without a rating, no claims list or a malformed reply as "no fact-check found"', () => {
    const replies = [
      { claims: [{ claimReview: [{ publisher: { name: 'X' } }] }] },
      { claims: [{ text: 'x' }] },
      {},
      { claims: 'nope' },
    ]
    for (const raw of replies) {
      expect(evidenceFromFactCheck(raw, 0, 'dam opens').verified).toBe(false)
    }
  })

  it('credits an unnamed publisher as "a fact-checker"', () => {
    const evidence = evidenceFromFactCheck({ claims: [{ claimReview: [{ textualRating: 'False' }] }] }, 0, 'dam opens')
    expect(evidence.detail).toBe('a fact-checker rated a matching claim "False".')
  })

  it('counts a nearby quake with no magnitude as an event of magnitude 0', () => {
    const evidence = evidenceFromFeed(
      { features: [{ properties: { mag: null }, geometry: { coordinates: [77.2, 28.6, 10] } }] },
      28.6,
      77.2,
    )
    expect(evidence.title).toBe('1 M2.5+ event(s) within 500 km, strongest M0.0')
  })

  it('converts carbon monoxide from ug/m3 to mg/m3 and drops pollutants with no reading', () => {
    expect(
      parseAirQuality({
        hourly: {
          pm10: [null],
          pm2_5: [null],
          nitrogen_dioxide: [],
          sulphur_dioxide: [],
          ozone: [],
          carbon_monoxide: [1500],
        },
      }),
    ).toEqual({ co: 1.5 })
  })
})

describe('civic adapter edges', () => {
  it('makes no weather or earthquake lookup for a traffic report, even with a location', async () => {
    const fetchJson = vi.fn(async () => ({}))
    const extraction = { ...CIVIC_POTHOLE, incidentKind: 'traffic' as const }
    const providers = fakeProviders({ extraction, gates: CIVIC_CONFIDENT, fetchJson })
    const plan = await new Pipeline(providers).run(getAdapter('civic'), {
      adapter: 'civic',
      text: 'jam',
      lat: 28.6,
      lon: 77.2,
    })
    expect(fetchJson).not.toHaveBeenCalled()
    expect(plan.evidence).toEqual([])
  })
})

describe('clinical adapter edges', () => {
  it('adds no air evidence when the air service returns no readings', async () => {
    const plan = await new Pipeline(fakeProviders({ extraction: CLINICAL_EXTRACT, fetchJson: async () => ({}) })).run(
      clinical,
      { ...request, lat: 28.6, lon: 77.2 },
    )
    expect(plan.evidence.some((item) => item.id === 'aqi')).toBe(false)
  })

  it('gives general air advice to someone without a respiratory condition', async () => {
    const extraction = { ...CLINICAL_EXTRACT, conditions: [], hasRespiratoryCondition: false }
    const plan = await new Pipeline(fakeProviders({ extraction, fetchJson: async () => SMOGGY_AIR })).run(clinical, {
      ...request,
      lat: 28.6,
      lon: 77.2,
    })
    expect(plan.actions.find((action) => action.id === 'act-aqi')?.detail).toBe(
      'Limit outdoor exertion and consider a well-fitted mask outdoors.',
    )
  })

  it('says no interaction was found, without calling it safe, when none match', async () => {
    const extraction = { ...CLINICAL_EXTRACT, medications: [{ name: 'Paracetamol', dose: null }] }
    const plan = await new Pipeline(fakeProviders({ extraction })).run(clinical, request)
    expect(plan.headline).toBe('No known interaction found in the seed table. This is not a safety guarantee.')
  })

  it('withholds the QR image, but keeps the signed packet, when the packet is too large to scan', async () => {
    // Random text does not compress, so the deflated packet stays above the QR size limit.
    const medications = Array.from({ length: 20 }, () => ({
      name: randomBytes(90).toString('hex'),
      dose: randomBytes(90).toString('hex'),
    }))
    const plan = await new Pipeline(fakeProviders({ extraction: { ...CLINICAL_EXTRACT, medications } })).run(
      clinical,
      request,
    )
    expect(plan.artifacts.packet).toMatch(/^VB1\./)
    expect(plan.artifacts.qrSvg).toBeUndefined()
  })
})

describe('clinical air-quality action', () => {
  const air = (value?: number): Evidence => ({
    id: 'aqi',
    kind: 'air-quality',
    title: 'AQI',
    detail: '-',
    source: 'test',
    verified: true,
    ...(value === undefined ? {} : { value }),
  })
  const actionIds = (evidence: Evidence) => clinicalActions(CLINICAL_EXTRACT, [evidence]).map((action) => action.id)

  it('adds the air action from AQI 201 ("Poor" on the CPCB scale) and not at 200', () => {
    expect(actionIds(air(200))).not.toContain('act-aqi')
    expect(actionIds(air(201))).toContain('act-aqi')
  })

  it('adds no air action when air-quality evidence carries no index value', () => {
    expect(actionIds(air())).toEqual(['act-ddi-1', 'act-share'])
  })
})

describe('packet verification edges', () => {
  it('rejects a correctly signed packet whose payload has the wrong shape', () => {
    const body = Buffer.from(deflateSync(strToU8(JSON.stringify({ v: 2 })))).toString('base64url')
    const signature = sign('sha256', Buffer.from(`VB1.${body}`), {
      key: signingKeys().privateKey,
      dsaEncoding: 'ieee-p1363',
    }).toString('base64url')
    expect(verifyPacket(`VB1.${body}.${signature}`, publicKeyB64())).toBeUndefined()
  })

  it('rejects a packet checked against a different key', () => {
    const other = generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey
    expect(verifyPacket('VB1.abc.def', publicKeyB64(other))).toBeUndefined()
  })
})

describe('fallback, cache, media and HTTP edges', () => {
  it('logs a network failure without a status as "network_or_timeout" and moves to the next model', async () => {
    const log = vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
    const call = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValue('ok')
    expect(await withModelFallback(['first', 'second'], call)).toBe('ok')
    expect(String(log.mock.calls[0]?.[0])).toContain('"status":"network_or_timeout"')
  })

  it('evicts the least recently used entry, honouring reads', () => {
    const cache = new LruCache<number>(2, 1_000)
    cache.set('a', 1)
    cache.set('b', 2)
    cache.get('a')
    cache.set('c', 3)
    expect([cache.get('a'), cache.get('b'), cache.get('c')]).toEqual([1, undefined, 3])
  })

  it('does not mistake a single 0xff byte for MP3 or AAC audio', () => {
    expect(detectMedia(Buffer.from([0xff]).toString('base64'))).toBeUndefined()
  })

  it('refuses a body whose declared length is too large before reading it', async () => {
    const handler = vi.fn(async () => NextResponse.json({}))
    const route = secureRoute(handler)
    const req = new NextRequest('http://localhost/api/x', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'content-length': String(13 * 1024 * 1024),
        'x-forwarded-for': '203.0.113.9',
      },
      body: '{}',
    })
    expect((await route(req)).status).toBe(413)
    expect(handler).not.toHaveBeenCalled()
  })
})

describe('client attachment reading', () => {
  it('names photos and audio correctly when the type is wrong', async () => {
    expect(await readAttachmentFile(new File(['x'], 'a.txt', { type: 'text/plain' }), 'image')).toEqual({
      ok: false,
      message: 'That file is not a photo.',
    })
    expect(await readAttachmentFile(new File(['x'], 'a.txt', { type: 'text/plain' }), 'audio')).toEqual({
      ok: false,
      message: 'That file is not an audio file.',
    })
  })

  it('reports an unreadable file instead of sending an empty attachment', async () => {
    vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (this: FileReader) {
      this.dispatchEvent(new ProgressEvent('error'))
    })
    expect(await readAttachmentFile(new File(['x'], 'a.png', { type: 'image/png' }), 'image')).toEqual({
      ok: false,
      message: 'The file could not be read. Please try another one.',
    })
  })
})
