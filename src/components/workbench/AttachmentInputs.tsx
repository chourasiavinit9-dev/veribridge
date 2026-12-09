// The photo, voice-note and dictation inputs of the form.

import type { AnalysisFormState } from '@/hooks/useAnalysisForm'
import { LIMITS } from '@/lib/constants'

import { AttachmentField } from './AttachmentField'
import { VoiceDictation } from './VoiceDictation'

const PHOTO_FIELD = {
  kind: 'image',
  label: 'Photo',
  help:
    'A prescription, medicine strip, injury, flood, road or news screenshot. ' +
    `JPEG, PNG or WebP, up to ${LIMITS.MEDIA_MB} MB.`,
  accept: 'image/jpeg,image/png,image/webp',
} as const

const VOICE_FIELD = {
  kind: 'audio',
  label: 'Voice note',
  help:
    'A recorded voice message, for example a WhatsApp voice note. ' +
    `OGG, MP3, WAV, AAC or FLAC, up to ${LIMITS.MEDIA_MB} MB.`,
  accept: 'audio/ogg,audio/opus,audio/mpeg,audio/mp3,audio/wav,audio/aac,audio/flac,.opus,.ogg',
} as const

export function AttachmentInputs({ form }: { form: AnalysisFormState }) {
  return (
    <fieldset>
      <legend>Add a photo or voice (optional)</legend>
      <AttachmentField {...PHOTO_FIELD} value={form.image} onChange={form.setImage} />
      <AttachmentField {...VOICE_FIELD} value={form.audio} onChange={form.setAudio} />
      <VoiceDictation
        onTranscript={(phrase) => form.setText((current) => (current ? `${current} ${phrase}` : phrase))}
      />
    </fieldset>
  )
}
