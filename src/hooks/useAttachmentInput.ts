'use client'
// File-input state: reads and checks the chosen file and keeps its error.

import { useRef, useState } from 'react'

import { type Attachment, readAttachmentFile } from '@/lib/client/readAttachmentFile'
import type { MediaKind } from '@/lib/constants'

/** File-input state: reads and checks the chosen file, keeps a readable error, and can clear the input. */
export function useAttachmentInput(kind: MediaKind, onChange: (attachment: Attachment | undefined) => void) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  /** Accepts the input's change event; only its file list is read. */
  async function onFile(event: { target: { files: FileList | null } }): Promise<void> {
    const file = event.target.files?.[0]
    if (!file) return
    const reading = await readAttachmentFile(file, kind)
    setError(reading.ok ? '' : reading.message)
    onChange(reading.ok ? reading.attachment : undefined)
  }
  function remove(): void {
    onChange(undefined)
    if (inputRef.current) inputRef.current.value = ''
  }
  return { inputRef, error, onFile, remove }
}
