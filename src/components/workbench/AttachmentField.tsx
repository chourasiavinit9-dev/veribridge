// One labelled file input for a photo or a voice note.

'use client'
import { useId } from 'react'

import { useAttachmentInput } from '@/hooks/useAttachmentInput'
import type { Attachment } from '@/lib/client/readAttachmentFile'
import type { MediaKind } from '@/lib/constants'

const PREVIEW_PX = { width: 160, height: 120 } as const

interface AttachmentFieldProps {
  kind: MediaKind
  label: string
  help: string
  accept: string
  value: Attachment | undefined
  onChange: (attachment: Attachment | undefined) => void
}

function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} role="alert" className="error">
      {message}
    </p>
  )
}

/**
 * Accessible file input: visible label, help text and errors linked by aria-describedby,
 * and a keyboard-reachable remove button.
 */
export function AttachmentField({ kind, label, help, accept, value, onChange }: AttachmentFieldProps) {
  const ids = { input: useId(), help: useId(), error: useId() }
  const { inputRef, error, onFile, remove } = useAttachmentInput(kind, onChange)
  return (
    <div className="attachment">
      <label htmlFor={ids.input}>{label}</label>
      <p id={ids.help} className="hint">
        {help}
      </p>
      <input
        ref={inputRef}
        id={ids.input}
        type="file"
        accept={accept}
        onChange={(event) => void onFile(event)}
        aria-describedby={error ? `${ids.help} ${ids.error}` : ids.help}
        aria-invalid={error ? true : undefined}
      />
      {error ? <FieldError id={ids.error} message={error} /> : null}
      {value ? <AttachmentPreview kind={kind} value={value} onRemove={remove} /> : null}
    </div>
  )
}

function AttachmentPreview({ kind, value, onRemove }: { kind: MediaKind; value: Attachment; onRemove: () => void }) {
  return (
    <div className="preview">
      {kind === 'image' ? (
        <img src={value.dataUrl} alt={`Attached: ${value.name}`} width={PREVIEW_PX.width} height={PREVIEW_PX.height} />
      ) : null}
      {kind === 'audio' ? <p>Attached: {value.name}</p> : null}
      <button type="button" className="secondary" onClick={onRemove}>
        Remove {kind === 'image' ? 'photo' : 'voice note'}
      </button>
    </div>
  )
}
