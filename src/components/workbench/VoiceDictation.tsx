'use client'
// Live dictation toggle that appends spoken phrases to the text.

import { useId } from 'react'

import { type Dictation, DICTATION_LANGUAGES, useDictation } from '@/hooks/useDictation'

function LanguageSelect({ id, dictation }: { id: string; dictation: Dictation }) {
  return (
    <select
      id={id}
      value={dictation.language}
      onChange={(event) => dictation.setLanguage(event.target.value)}
      disabled={dictation.listening}
    >
      {DICTATION_LANGUAGES.map((option) => (
        <option key={option.code} value={option.code}>
          {option.label}
        </option>
      ))}
    </select>
  )
}

function DictationControls({ dictation }: { dictation: Dictation }) {
  const languageId = useId()
  return (
    <div className="dictation">
      <label htmlFor={languageId}>Dictation language</label>
      <LanguageSelect id={languageId} dictation={dictation} />
      <button type="button" className="secondary" aria-pressed={dictation.listening} onClick={dictation.toggle}>
        {dictation.listening ? '⏹ Stop dictation' : '🎤 Start dictation'}
      </button>
      <p role="status" aria-live="polite" className="hint">
        {dictation.listening ? 'Listening… speak now.' : ''}
      </p>
    </div>
  )
}

/**
 * Live dictation appends finished phrases to the text box. Unsupported browsers get a clear alternative,
 * not a broken button.
 */
export function VoiceDictation({ onTranscript }: { onTranscript: (phrase: string) => void }) {
  const dictation = useDictation(onTranscript)
  if (!dictation.supported) {
    return (
      <p className="hint">
        Live dictation is not available in this browser. You can attach a recorded voice note instead.
      </p>
    )
  }
  return <DictationControls dictation={dictation} />
}
