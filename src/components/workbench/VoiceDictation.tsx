'use client'
// Live dictation toggle that appends spoken phrases to the text.

import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'

/** Minimal typing for the Web Speech API, which TypeScript's DOM library does not ship. */
interface RecognitionResultEvent {
  resultIndex: number
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>
}
interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((event: RecognitionResultEvent) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
  start(): void
  stop(): void
}
type RecognitionConstructor = new () => Recognition

const isRecognitionConstructor = (value: unknown): value is RecognitionConstructor => typeof value === 'function'

/** The standard constructor if the browser has it, otherwise Chrome's prefixed one. */
function recognitionConstructor(): RecognitionConstructor | undefined {
  const candidates: unknown[] = [
    Reflect.get(globalThis, 'SpeechRecognition'),
    Reflect.get(globalThis, 'webkitSpeechRecognition'),
  ]
  return candidates.find(isRecognitionConstructor)
}

const noSubscription = (): (() => void) => () => undefined

const LANGUAGES = [
  { code: 'en-IN', label: 'English (India)' },
  { code: 'hi-IN', label: 'Hindi' },
] as const

function useDictation(onTranscript: (phrase: string) => void) {
  // Server render says unsupported; the browser snapshot decides after hydration, without setState in an effect.
  const supported = useSyncExternalStore(
    noSubscription,
    () => recognitionConstructor() !== undefined,
    () => false,
  )
  const [listening, setListening] = useState(false)
  const [language, setLanguage] = useState<string>(LANGUAGES[0].code)
  const recognition = useRef<Recognition | null>(null)
  useEffect(() => () => recognition.current?.stop(), [])
  function toggle(): void {
    if (listening) return recognition.current?.stop()
    const Constructor = recognitionConstructor()
    if (!Constructor) return
    recognition.current = startRecognition(new Constructor(), language, onTranscript, () => setListening(false))
    setListening(true)
  }
  return { supported, listening, language, setLanguage, toggle }
}

type Dictation = ReturnType<typeof useDictation>

function LanguageSelect({ id, dictation }: { id: string; dictation: Dictation }) {
  return (
    <select
      id={id}
      value={dictation.language}
      onChange={(event) => dictation.setLanguage(event.target.value)}
      disabled={dictation.listening}
    >
      {LANGUAGES.map((option) => (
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

function startRecognition(
  instance: Recognition,
  language: string,
  onTranscript: (phrase: string) => void,
  onStop: () => void,
): Recognition {
  instance.lang = language
  instance.interimResults = false
  instance.continuous = true
  instance.onresult = (event) => {
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const recognised = event.results[index]
      if (recognised?.isFinal) onTranscript(recognised[0]?.transcript.trim() ?? '')
    }
  }
  instance.onend = onStop
  instance.onerror = onStop
  instance.start()
  return instance
}
