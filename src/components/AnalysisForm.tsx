// The input form and its result region.
'use client'
import { type FormEvent, useId } from 'react'

import { type AnalysisFormState, useAnalysisForm } from '@/hooks/useAnalysisForm'
import { useAnalyzeRequest } from '@/hooks/useAnalyzeRequest'
import { LIMITS } from '@/lib/constants'

import { type AdapterOption, AdapterPicker } from './AdapterPicker'
import { AttachmentField } from './AttachmentField'
import { CoordinateFields } from './CoordinateFields'
import { ExampleButtons } from './ExampleButtons'
import { LocationButton } from './LocationButton'
import { ResultRegion } from './ResultRegion'
import { VoiceDictation } from './VoiceDictation'

export type { AdapterOption }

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

function InputSources({ form }: { form: AnalysisFormState }) {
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

function MessyTextBox({ form, placeholder }: { form: AnalysisFormState; placeholder: string | undefined }) {
  const textId = useId()
  return (
    <>
      <label htmlFor={textId}>Type, paste or dictate the messy input</label>
      <textarea
        id={textId}
        value={form.text}
        onChange={(event) => form.setText(event.target.value)}
        placeholder={placeholder}
        rows={7}
        maxLength={LIMITS.TEXT_CHARS}
      />
    </>
  )
}

function LocationInputs({ form }: { form: AnalysisFormState }) {
  return (
    <>
      <CoordinateFields lat={form.lat} lon={form.lon} onLat={form.setLat} onLon={form.setLon} />
      <LocationButton
        onLocate={(lat, lon) => {
          form.setLat(String(lat))
          form.setLon(String(lon))
        }}
      />
    </>
  )
}

function FormFields({
  adapters,
  form,
  headingId,
}: {
  adapters: readonly AdapterOption[]
  form: AnalysisFormState
  headingId: string
}) {
  const adapter = adapters.find((option) => option.id === form.adapterId)
  return (
    <>
      <h2 id={headingId}>Bridge a messy input</h2>
      <AdapterPicker adapters={adapters} selected={form.adapterId} onSelect={form.setAdapterId} />
      <MessyTextBox form={form} placeholder={adapter?.placeholder} />
      <InputSources form={form} />
      <LocationInputs form={form} />
    </>
  )
}

interface BridgeFormProps {
  adapters: readonly AdapterOption[]
  form: AnalysisFormState
  busy: boolean
  onSubmit: () => void
}

function BridgeForm({ adapters, form, busy, onSubmit }: BridgeFormProps) {
  const headingId = useId()
  function handleSubmit(event: FormEvent): void {
    event.preventDefault()
    onSubmit()
  }
  return (
    <form
      id="bridge"
      className="card card-blue workbench"
      onSubmit={handleSubmit}
      aria-busy={busy}
      aria-labelledby={headingId}
    >
      <FormFields adapters={adapters} form={form} headingId={headingId} />
      <button type="submit" className="submit" disabled={busy || !form.hasInput}>
        Bridge to verified actions
      </button>
    </form>
  )
}

export function AnalysisForm({ adapters }: { adapters: readonly AdapterOption[] }) {
  const form = useAnalysisForm(adapters[0]?.id ?? 'clinical')
  const { state, submit } = useAnalyzeRequest()
  return (
    <>
      <ExampleButtons onPick={form.loadExample} />
      <BridgeForm
        adapters={adapters}
        form={form}
        busy={state.phase === 'loading'}
        onSubmit={() => void submit(form.request)}
      />
      <ResultRegion state={state} />
    </>
  )
}
