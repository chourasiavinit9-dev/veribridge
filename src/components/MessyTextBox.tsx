// The labelled text area for typed or dictated input.

import { useId } from 'react'

import type { AnalysisFormState } from '@/hooks/useAnalysisForm'
import { LIMITS } from '@/lib/constants'

export function MessyTextBox({ form, placeholder }: { form: AnalysisFormState; placeholder: string | undefined }) {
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
