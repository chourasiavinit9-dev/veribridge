import { describe, expect, it, vi } from 'vitest'

import { getAdapter } from '@/lib/core/adapterRegistry'
import { Pipeline } from '@/lib/core/analysisPipeline'
import { AnalyzeRequestSchema } from '@/lib/core/bridgeSchemas'
import { mergeFloors } from '@/lib/core/emergencyFloor'
import { describeMedia, detectMedia, mediaSchema } from '@/lib/core/mediaValidation'

import { CIVIC_CONFIDENT, CLINICAL_EXTRACT, fakeProviders, OGG_B64, PNG_B64 } from './test-doubles'

const b64 = (bytes: number[] | string): string =>
  Buffer.from(typeof bytes === 'string' ? bytes : Uint8Array.from(bytes)).toString('base64')

describe('media detection from real file signatures', () => {
  it.each([
    ['image/jpeg', b64([0xff, 0xd8, 0xff, 0xe0, 0, 0x10])],
    ['image/png', PNG_B64],
    ['image/webp', b64('RIFF\u0000\u0000\u0000\u0000WEBPVP8 ')],
    ['audio/wav', b64('RIFF\u0000\u0000\u0000\u0000WAVEfmt ')],
    ['audio/ogg', OGG_B64],
    ['audio/flac', b64('fLaC\u0000\u0000\u0000"')],
    ['audio/mp3', b64('ID3\u0004\u0000\u0000')],
    ['audio/mp3', b64([0xff, 0xfb, 0x90, 0x64])],
    ['audio/aac', b64([0xff, 0xf1, 0x50, 0x80])],
  ])('detects %s', (mimeType, data) => {
    expect(detectMedia(data)?.mimeType).toBe(mimeType)
  })

  it('recognises no type for a PDF or for text that is not base64', () => {
    expect(detectMedia(b64('%PDF-1.7 hello'))).toBeUndefined()
    expect(detectMedia('@@@@')).toBeUndefined()
  })

  it('validates kind, size and base64, ignoring any claimed type', () => {
    expect(mediaSchema('image').parse(PNG_B64)).toMatchObject({ kind: 'image', mimeType: 'image/png' })
    expect(mediaSchema('image').safeParse(OGG_B64).success).toBe(false)
    expect(mediaSchema('audio').safeParse(`data:audio/ogg;base64,${OGG_B64}`).success).toBe(false)
    expect(mediaSchema('audio').safeParse('A'.repeat(6_000_000)).success).toBe(false)
  })

  it('describes the mix of text, photo and voice note for the ledger', () => {
    expect(describeMedia([], true)).toBe('text only')
    expect(describeMedia([{ kind: 'audio', mimeType: 'audio/ogg', data: '' }], true)).toBe('text + audio (audio/ogg)')
    expect(describeMedia([{ kind: 'audio', mimeType: 'audio/ogg', data: '' }], false)).toBe('audio (audio/ogg)')
  })
})

describe('request schema with photos and voice notes', () => {
  it('accepts a photo or a voice note without any text', () => {
    expect(AnalyzeRequestSchema.safeParse({ adapter: 'clinical', image: PNG_B64 }).success).toBe(true)
    expect(AnalyzeRequestSchema.parse({ adapter: 'civic', audio: OGG_B64 }).text).toBe('')
  })

  it('requires at least one of text, photo or voice note', () => {
    const result = AnalyzeRequestSchema.safeParse({ adapter: 'clinical', text: '   ' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.message).toMatch(/text, a photo or a voice note/i)
  })
})

describe('pipeline with photos and voice notes', () => {
  const clinical = getAdapter('clinical')
  const photo = { kind: 'image' as const, mimeType: 'image/png', data: PNG_B64 }

  it('passes attachments to both the extractor and the gates and records the input mix', async () => {
    const providers = fakeProviders({ extraction: CLINICAL_EXTRACT })
    const plan = await new Pipeline(providers).run(clinical, { adapter: 'clinical', text: '', image: photo })
    expect(providers.extractor.extract.mock.calls[0]?.[0]).toMatchObject({ text: '', media: [photo] })
    expect(providers.decider.decide.mock.calls[0]?.[2]).toEqual([photo])
    expect(plan.ledger[0]?.detail).toBe('Received image (image/png).')
  })

  it('caches per attachment: a different photo is a new model call', async () => {
    const providers = fakeProviders({ extraction: CLINICAL_EXTRACT })
    const pipeline = new Pipeline(providers)
    await pipeline.run(clinical, { adapter: 'clinical', text: 'x', image: photo })
    await pipeline.run(clinical, { adapter: 'clinical', text: 'x', image: photo })
    await pipeline.run(clinical, { adapter: 'clinical', text: 'x', image: { ...photo, data: `${PNG_B64}AAAA` } })
    expect(providers.extractor.extract).toHaveBeenCalledTimes(2)
  })

  it('runs the emergency rules on a transcribed voice note, so speech alone can trigger 112', async () => {
    const extraction = { ...CLINICAL_EXTRACT, mediaText: 'Please help, my husband has chest pain and is sweating' }
    const voice = { kind: 'audio' as const, mimeType: 'audio/ogg', data: OGG_B64 }
    const plan = await new Pipeline(fakeProviders({ extraction })).run(clinical, {
      adapter: 'clinical',
      text: '',
      audio: voice,
    })
    expect(plan.status).toBe('emergency')
    expect(plan.actions[0]?.label).toContain('112')
    expect(plan.headline).toMatch(/^Emergency signs detected/)
    expect(plan.ledger.some((entry) => entry.stage === 'floor-media')).toBe(true)
  })

  it('shows the fixed 112 safety net when a photo-only input cannot be analysed', async () => {
    const plan = await new Pipeline(fakeProviders({ extraction: new Error('down') })).run(clinical, {
      adapter: 'clinical',
      text: '',
      image: photo,
    })
    expect(plan.status).toBe('degraded')
    expect(plan.actions[0]?.id).toBe('safety-net')
  })

  it('reads a civic photo of a flooded road and attaches weather evidence', async () => {
    const extraction = {
      mediaText: '',
      incidentKind: 'flood',
      summary: 'Road under water in Velachery.',
      locationText: 'Velachery',
      severity: 'high',
      claims: [],
    }
    const fetchJson = vi.fn(async () => ({ daily: { precipitation_sum: [120.4, 30], temperature_2m_max: [29, 30] } }))
    const plan = await new Pipeline(fakeProviders({ extraction, gates: CIVIC_CONFIDENT, fetchJson })).run(
      getAdapter('civic'),
      { adapter: 'civic', text: '', image: photo, lat: 12.98, lon: 80.22 },
    )
    expect(plan.evidence.find((item) => item.id === 'weather')?.corroborates).toBe(true)
    expect(plan.artifacts.capXml).toContain('<certainty>Likely</certainty>')
  })
})

describe('mergeFloors', () => {
  it('combines reasons and removes duplicate actions', () => {
    const call = {
      id: 'floor-112',
      kind: 'call' as const,
      label: 'Call 112',
      detail: '',
      verified: true,
      evidenceIds: [],
    }
    const merged = mergeFloors(
      { emergency: false, reasons: [], actions: [] },
      { emergency: true, reasons: ['a', 'a'], actions: [call] },
    )
    expect(merged).toEqual({ emergency: true, reasons: ['a'], actions: [call] })
    expect(mergeFloors(merged, merged).actions).toHaveLength(1)
  })
})
