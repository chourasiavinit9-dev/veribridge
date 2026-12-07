import { z } from 'zod'

import { LIMITS, type MEDIA_KINDS } from '../constants'

type MediaKind = (typeof MEDIA_KINDS)[number]

export interface Media {
  kind: MediaKind
  mimeType: string
  /** Base64 without a data-URL prefix. */
  data: string
}

interface Signature {
  mimeType: string
  kind: MediaKind
  matches: (bytes: Uint8Array) => boolean
}

const ascii = (bytes: Uint8Array, offset: number, text: string): boolean =>
  [...text].every((char, index) => bytes[offset + index] === char.charCodeAt(0))

/** Isomorphic (browser and Node) decode of the first bytes only. */
function headBytes(data: string): Uint8Array {
  try {
    return Uint8Array.from(atob(data.slice(0, LIMITS.MEDIA_SNIFF_BASE64_CHARS)), (char) => char.charCodeAt(0))
  } catch {
    return new Uint8Array()
  }
}

/**
 * The MIME type is decided from the file's leading bytes, never from what the client claims.
 * Audio types are the formats Gemini documents for audio understanding.
 */
const SIGNATURES: readonly Signature[] = [
  { mimeType: 'image/jpeg', kind: 'image', matches: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mimeType: 'image/png', kind: 'image', matches: (b) => ascii(b, 1, 'PNG') && b[0] === 0x89 },
  { mimeType: 'image/webp', kind: 'image', matches: (b) => ascii(b, 0, 'RIFF') && ascii(b, 8, 'WEBP') },
  { mimeType: 'audio/wav', kind: 'audio', matches: (b) => ascii(b, 0, 'RIFF') && ascii(b, 8, 'WAVE') },
  { mimeType: 'audio/ogg', kind: 'audio', matches: (b) => ascii(b, 0, 'OggS') },
  { mimeType: 'audio/flac', kind: 'audio', matches: (b) => ascii(b, 0, 'fLaC') },
  {
    mimeType: 'audio/mp3',
    kind: 'audio',
    matches: (b) => ascii(b, 0, 'ID3') || (b[0] === 0xff && ((b[1] ?? 0) & 0xe6) === 0xe2),
  },
  { mimeType: 'audio/aac', kind: 'audio', matches: (b) => b[0] === 0xff && ((b[1] ?? 0) & 0xf6) === 0xf0 },
]

export function detectMedia(data: string): Pick<Media, 'kind' | 'mimeType'> | undefined {
  const head = headBytes(data)
  const signature = SIGNATURES.find((candidate) => candidate.matches(head))
  return signature ? { kind: signature.kind, mimeType: signature.mimeType } : undefined
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/

/** A base64 attachment whose real type must be `expected`. Output is a typed `Media`. */
export function mediaSchema(expected: MediaKind) {
  return z
    .string()
    .max(LIMITS.MEDIA_BASE64_CHARS, `${expected} must be ${LIMITS.MEDIA_MB} MB or smaller`)
    .regex(BASE64, `${expected} must be base64 without a data-URL prefix`)
    .transform((data, context): Media => {
      const detected = detectMedia(data)
      if (detected?.kind !== expected) {
        context.addIssue({ code: 'custom', message: `unsupported ${expected} format` })
        return z.NEVER
      }
      return { ...detected, data }
    })
}

/** Names what actually arrived, so the ledger never reports typed text for a photo- or voice-only request. */
export function describeMedia(media: readonly Media[], hasText: boolean): string {
  if (media.length === 0) return 'text only'
  return [...(hasText ? ['text'] : []), ...media.map((item) => `${item.kind} (${item.mimeType})`)].join(' + ')
}
