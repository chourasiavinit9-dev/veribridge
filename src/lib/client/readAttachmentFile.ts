// Reads and checks a chosen file in the browser.

import { LIMITS, type MediaKind } from '@/lib/constants'

export interface Attachment {
  name: string
  /** Base64 without the data-URL prefix (what the API expects). */
  data: string
  /** Full data URL, used only for the on-screen photo preview. */
  dataUrl: string
}

type AttachmentResult = { ok: true; attachment: Attachment } | { ok: false; message: string }

/** Client-side checks give fast, readable errors; the server re-checks the real file type from its bytes. */
export async function readAttachmentFile(file: File, kind: MediaKind): Promise<AttachmentResult> {
  if (!file.type.startsWith(`${kind}/`))
    return { ok: false, message: `That file is not ${kind === 'image' ? 'a photo' : 'an audio file'}.` }
  if (file.size > LIMITS.MEDIA_BYTES)
    return { ok: false, message: `That file is larger than ${LIMITS.MEDIA_MB} MB. Please choose a smaller one.` }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('read failed'))
    reader.readAsDataURL(file)
  }).catch(() => '')
  const base64 = dataUrl.split(',')[1] ?? ''
  return base64
    ? { ok: true, attachment: { name: file.name, data: base64, dataUrl } }
    : { ok: false, message: 'The file could not be read. Please try another one.' }
}
