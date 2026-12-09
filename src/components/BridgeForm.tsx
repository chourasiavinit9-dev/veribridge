// The form card: heading, input fields and the submit button.

import { type FormEvent, useId } from 'react'

import type { AnalysisFormState } from '@/hooks/useAnalysisForm'

import { type AdapterOption, AdapterPicker } from './AdapterPicker'
import { AttachmentInputs } from './AttachmentInputs'
import { LocationInputs } from './LocationInputs'
import { MessyTextBox } from './MessyTextBox'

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
      <AttachmentInputs form={form} />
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

export function BridgeForm({ adapters, form, busy, onSubmit }: BridgeFormProps) {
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
