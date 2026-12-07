'use client'
import { useId, type FormEvent } from 'react'
import { useVeriBridge } from '@/hooks/useVeriBridge'
import { useWorkbenchForm, type WorkbenchForm } from '@/hooks/useWorkbenchForm'
import { AdapterPicker, type AdapterOption } from './AdapterPicker'
import { AttachmentField } from './AttachmentField'
import { CoordinateFields } from './CoordinateFields'
import { ExampleButtons } from './ExampleButtons'
import { LocationButton } from './LocationButton'
import { ResultRegion } from './ResultRegion'
import { VoiceDictation } from './VoiceDictation'

export type { AdapterOption }

function InputSources({ form }: { form: WorkbenchForm }) {
  return (
    <fieldset>
      <legend>Add a photo or voice (optional)</legend>
      <AttachmentField
        kind="image"
        label="Photo"
        help="A prescription, medicine strip, injury, flood, road or news screenshot. JPEG, PNG or WebP, up to 4 MB."
        accept="image/jpeg,image/png,image/webp"
        value={form.image}
        onChange={form.setImage}
      />
      <AttachmentField
        kind="audio"
        label="Voice note"
        help="A recorded voice message, for example a WhatsApp voice note. OGG, MP3, WAV, AAC or FLAC, up to 4 MB."
        accept="audio/ogg,audio/opus,audio/mpeg,audio/mp3,audio/wav,audio/aac,audio/flac,.opus,.ogg"
        value={form.audio}
        onChange={form.setAudio}
      />
      <VoiceDictation
        onTranscript={(phrase) => form.setText((current) => (current ? `${current} ${phrase}` : phrase))}
      />
    </fieldset>
  )
}

function MessyTextBox({ form, placeholder }: { form: WorkbenchForm; placeholder: string | undefined }) {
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
        maxLength={6000}
      />
    </>
  )
}

function LocationInputs({ form }: { form: WorkbenchForm }) {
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

export function Workbench({ adapters }: { adapters: readonly AdapterOption[] }) {
  const headingId = useId()
  const form = useWorkbenchForm(adapters[0]?.id ?? 'clinical')
  const { state, submit } = useVeriBridge()
  const adapter = adapters.find((option) => option.id === form.adapterId)
  function onSubmit(event: FormEvent): void {
    event.preventDefault()
    void submit(form.request)
  }
  return (
    <>
      <ExampleButtons onPick={form.loadExample} />
      <form
        id="bridge"
        className="card card-blue workbench"
        onSubmit={onSubmit}
        aria-busy={state.phase === 'loading'}
        aria-labelledby={headingId}
      >
        <h2 id={headingId}>Bridge a messy input</h2>
        <AdapterPicker adapters={adapters} selected={form.adapterId} onSelect={form.setAdapterId} />
        <MessyTextBox form={form} placeholder={adapter?.placeholder} />
        <InputSources form={form} />
        <LocationInputs form={form} />
        <button type="submit" className="submit" disabled={state.phase === 'loading' || !form.hasInput}>
          Bridge to verified actions
        </button>
      </form>
      <ResultRegion state={state} />
    </>
  )
}
