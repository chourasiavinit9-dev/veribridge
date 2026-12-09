'use client'
// Speech-recognition state: support detection, language, and the listening toggle.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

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

export const DICTATION_LANGUAGES = [
  { code: 'en-IN', label: 'English (India)' },
  { code: 'hi-IN', label: 'Hindi' },
] as const

export function useDictation(onTranscript: (phrase: string) => void) {
  // Server render says unsupported; the browser snapshot decides after hydration, without setState in an effect.
  const supported = useSyncExternalStore(
    noSubscription,
    () => recognitionConstructor() !== undefined,
    () => false,
  )
  const [listening, setListening] = useState(false)
  const [language, setLanguage] = useState<string>(DICTATION_LANGUAGES[0].code)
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

export type Dictation = ReturnType<typeof useDictation>
