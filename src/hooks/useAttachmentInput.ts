'use client'
import { useRef, useState, type ChangeEvent } from 'react'
import { readAttachment, type Attachment } from '@/lib/client/files'

/** File-input state: reads and checks the chosen file, keeps a readable error, and can clear the input. */
export function useAttachmentInput(kind: 'image' | 'audio', onChange: (attachment: Attachment | undefined) => void) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  async function onFile(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0]
    if (!file) return
    const result = await readAttachment(file, kind)
    setError(result.ok ? '' : result.message)
    onChange(result.ok ? result.attachment : undefined)
  }
  function remove(): void {
    onChange(undefined)
    if (inputRef.current) inputRef.current.value = ''
  }
  return { inputRef, error, onFile, remove }
}
