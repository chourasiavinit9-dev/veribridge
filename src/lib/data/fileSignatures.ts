// Leading-byte signatures of the accepted photo and audio formats.

/**
 * Leading-byte signatures of the photo and audio formats VeriBridge accepts. The MIME type is decided from these
 * bytes, never from what the client claims. Audio types are the formats Gemini documents for audio understanding.
 */

import type { MediaKind } from '@/lib/constants'

/** At `offset`, either an ASCII string, or a byte that equals `value` after an optional bit `mask`. */
export type BytePattern = { offset: number; ascii: string } | { offset: number; value: number; mask?: number }

/** A format matches when every pattern in any one of its alternatives matches. Checked in this order. */
export interface FileSignature {
  mimeType: string
  kind: MediaKind
  alternatives: ReadonlyArray<readonly BytePattern[]>
}

const RIFF = { offset: 0, ascii: 'RIFF' }

export const FILE_SIGNATURES: readonly FileSignature[] = [
  {
    mimeType: 'image/jpeg',
    kind: 'image',
    alternatives: [
      [
        { offset: 0, value: 0xff },
        { offset: 1, value: 0xd8 },
        { offset: 2, value: 0xff },
      ],
    ],
  },
  {
    mimeType: 'image/png',
    kind: 'image',
    alternatives: [
      [
        { offset: 1, ascii: 'PNG' },
        { offset: 0, value: 0x89 },
      ],
    ],
  },
  { mimeType: 'image/webp', kind: 'image', alternatives: [[RIFF, { offset: 8, ascii: 'WEBP' }]] },
  { mimeType: 'audio/wav', kind: 'audio', alternatives: [[RIFF, { offset: 8, ascii: 'WAVE' }]] },
  { mimeType: 'audio/ogg', kind: 'audio', alternatives: [[{ offset: 0, ascii: 'OggS' }]] },
  { mimeType: 'audio/flac', kind: 'audio', alternatives: [[{ offset: 0, ascii: 'fLaC' }]] },
  {
    mimeType: 'audio/mp3',
    kind: 'audio',
    // An ID3 tag, or an MPEG audio frame header (frame sync plus layer bits).
    alternatives: [
      [{ offset: 0, ascii: 'ID3' }],
      [
        { offset: 0, value: 0xff },
        { offset: 1, value: 0xe2, mask: 0xe6 },
      ],
    ],
  },
  {
    mimeType: 'audio/aac',
    kind: 'audio',
    // An ADTS frame header.
    alternatives: [
      [
        { offset: 0, value: 0xff },
        { offset: 1, value: 0xf0, mask: 0xf6 },
      ],
    ],
  },
]
