import { vi } from 'vitest'
import { z } from 'zod'

import type { CivicExtract } from '@/lib/adapters/civic/civicExtractSchema'
import type { Decider, Extractor, GateAnswer, JsonFetcher, Providers } from '@/lib/ai/aiProviders'
import { AnalyzeResponseSchema } from '@/lib/core/bridgeSchemas'

export const NOW = new Date('2026-12-06T10:00:00.000Z')

export const CONFIDENT: GateAnswer[] = [
  { name: 'urgent', probability: 0.05, confidence: 0.95 },
  { name: 'complete', probability: 0.95, confidence: 0.95 },
  { name: 'injection', probability: 0.02, confidence: 0.98 },
]

export const CIVIC_CONFIDENT: GateAnswer[] = [
  { name: 'credible', probability: 0.9, confidence: 0.9 },
  { name: 'actionable', probability: 0.9, confidence: 0.9 },
  { name: 'injection', probability: 0.02, confidence: 0.98 },
]

interface Options {
  extraction?: unknown | Error
  gates?: GateAnswer[] | Error
  fetchJson?: JsonFetcher
}

/** Deterministic providers: the model calls return canned answers, so tests never touch the network. */
export function fakeProviders(options: Options = {}): Providers & {
  extractor: Extractor & { extract: ReturnType<typeof vi.fn> }
  decider: Decider & { decide: ReturnType<typeof vi.fn> }
} {
  const extraction = options.extraction ?? {}
  const gates = options.gates ?? CONFIDENT
  return {
    extractor: {
      extract: vi.fn(async () => {
        if (extraction instanceof Error) throw extraction
        return typeof extraction === 'string' ? extraction : JSON.stringify(extraction)
      }),
    },
    decider: {
      decide: vi.fn(async () => {
        if (gates instanceof Error) throw gates
        return gates
      }),
    },
    fetchJson: options.fetchJson ?? (async () => ({})),
    now: () => NOW,
  }
}

export const CLINICAL_EXTRACT = {
  mediaText: '',
  ageYears: 72,
  symptoms: [],
  medications: [
    { name: 'Ecosprin', dose: '75mg' },
    { name: 'Coumadin', dose: null },
  ],
  conditions: ['asthma'],
  allergies: [],
  hasRespiratoryCondition: true,
}

export const CIVIC_RUMOR: CivicExtract = {
  mediaText: '',
  incidentKind: 'rumor',
  summary: 'Forward claims dam gates open tonight.',
  locationText: 'Sector 9',
  severity: null,
  claims: ['Dam gates will open tonight'],
}

/** Smallest real file headers, so magic-byte detection runs on genuine signatures. */
export const PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
export const OGG_B64 = Buffer.from('OggS\u0000\u0002 voice note bytes').toString('base64')

export const CIVIC_POTHOLE: CivicExtract = {
  mediaText: '',
  incidentKind: 'pothole',
  summary: 'Large pothole near the Sector 9 market.',
  locationText: 'Sector 9 market, Noida',
  severity: 'medium',
  claims: [],
}

/** Reads a JSON response and checks its shape, so tests never assert a type with `as`. */
export async function readJson<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  return schema.parse(await response.json())
}

type RecordedMock = { mock: { calls: ReadonlyArray<readonly unknown[]> } }

/** One argument of one recorded mock call, checked against a schema. */
export function callArg<T>(mock: RecordedMock, schema: z.ZodType<T>, call = 0, arg = 0): T {
  return schema.parse(mock.mock.calls[call]?.[arg])
}

export const ModelCallSchema = z.object({ model: z.string() })
export const PlanBodySchema = AnalyzeResponseSchema.extend({ requestId: z.string() })
export const ErrorBodySchema = z.object({
  error: z.string(),
  issues: z.array(z.object({ path: z.array(z.union([z.string(), z.number()])), message: z.string() })).optional(),
  requestId: z.string(),
})
export const VerifyBodySchema = z.object({
  valid: z.boolean(),
  issuedAt: z.string().nullable(),
  keyId: z.string().nullable(),
  requestId: z.string(),
})
export const AdaptersBodySchema = z.object({ adapters: z.array(z.object({ id: z.string() })) })

/** Stand-ins for the two Gemini SDK methods the app calls. Mock the SDK with FakeGoogleGenAI; reset these per test. */
export const geminiSdk = { generateContent: vi.fn(), createDecision: vi.fn() }

export class FakeGoogleGenAI {
  models = { generateContent: geminiSdk.generateContent }
  decisions = { create: geminiSdk.createDecision }
}

export interface FakeRecognitionInstance {
  lang: string
  onresult: ((event: unknown) => void) | null
}

/** Installs a fake Web Speech API (Chrome's prefixed name) and returns every instance the page creates. */
export function installFakeSpeechRecognition(): FakeRecognitionInstance[] {
  const instances: FakeRecognitionInstance[] = []
  class FakeRecognition {
    lang = ''
    interimResults = true
    continuous = false
    onresult: ((event: unknown) => void) | null = null
    onend: (() => void) | null = null
    onerror: (() => void) | null = null
    start = vi.fn()
    stop = vi.fn(() => this.onend?.())
    constructor() {
      instances.push(this)
    }
  }
  vi.stubGlobal('webkitSpeechRecognition', FakeRecognition)
  return instances
}

/** A speech recognition result list entry, as the browser reports it. */
export const speechResult = (transcript: string, isFinal: boolean) => Object.assign([{ transcript }], { isFinal })

/** Open-Meteo air-quality reply for very poor air (AQI above 300 on the CPCB scale). */
export const SMOGGY_AIR = {
  hourly: {
    pm10: [300],
    pm2_5: [200],
    nitrogen_dioxide: [20],
    sulphur_dioxide: [10],
    ozone: [30],
    carbon_monoxide: [500],
  },
}
