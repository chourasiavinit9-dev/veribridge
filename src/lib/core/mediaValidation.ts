// Photo and voice-note types, checked from the file bytes.

import { z } from 'zod'

import { LIMITS, type MediaKind } from '@/lib/constants'
import { type BytePattern, FILE_SIGNATURES, type FileSignature } from '@/lib/data/fileSignatures'

/** A byte compared without a mask. */
const ALL_BITS = 0xff

export interface Media {
  kind: MediaKind
  mimeType: string
  /** Base64 without a data-URL prefix. */
  data: string
}

const ascii = (bytes: Uint8Array, offset: number, text: string): boolean =>
  [...text].every((char, index) => bytes[offset + index] === char.charCodeAt(0))

/** Isomorphic (browser and Node) decode of the first bytes only. */
function headBytes(base64: string): Uint8Array {
  try {
    return Uint8Array.from(atob(base64.slice(0, LIMITS.MEDIA_SNIFF_BASE64_CHARS)), (char) => char.charCodeAt(0))
  } catch {
    return new Uint8Array()
  }
}

function matchesPattern(bytes: Uint8Array, pattern: BytePattern): boolean {
  if ('ascii' in pattern) return ascii(bytes, pattern.offset, pattern.ascii)
  const byte = bytes[pattern.offset]
  return byte !== undefined && (byte & (pattern.mask ?? ALL_BITS)) === pattern.value
}

const matchesSignature = (bytes: Uint8Array, signature: FileSignature): boolean =>
  signature.alternatives.some((patterns) => patterns.every((pattern) => matchesPattern(bytes, pattern)))

export function detectMedia(base64: string): Pick<Media, 'kind' | 'mimeType'> | undefined {
  const head = headBytes(base64)
  const signature = FILE_SIGNATURES.find((candidate) => matchesSignature(head, candidate))
  return signature ? { kind: signature.kind, mimeType: signature.mimeType } : undefined
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/

/** A base64 attachment whose real type must be `expected`. Output is a typed `Media`. */
export function mediaSchema(expected: MediaKind) {
  return z
    .string()
    .max(LIMITS.MEDIA_BASE64_CHARS, `${expected} must be ${LIMITS.MEDIA_MB} MB or smaller`)
    .regex(BASE64, `${expected} must be base64 without a data-URL prefix`)
    .transform((base64, context): Media => {
      const detected = detectMedia(base64)
      if (detected?.kind !== expected) {
        context.addIssue({ code: 'custom', message: `unsupported ${expected} format` })
        return z.NEVER
      }
      return { ...detected, data: base64 }
    })
}

/** Names what actually arrived, so the ledger never reports typed text for a photo- or voice-only request. */
export function describeMedia(media: readonly Media[], hasText: boolean): string {
  if (media.length === 0) return 'text only'
  return [...(hasText ? ['text'] : []), ...media.map((item) => `${item.kind} (${item.mimeType})`)].join(' + ')
}
