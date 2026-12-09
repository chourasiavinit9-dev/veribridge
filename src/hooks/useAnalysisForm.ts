// Form field state and the request built from it.

'use client'
import { useState } from 'react'

import type { Attachment } from '@/lib/client/readAttachmentFile'
import { COORDINATES } from '@/lib/constants'
import type { AdapterId, AnalyzeInput } from '@/lib/core/bridgeSchemas'

function parseCoordinate(value: string, min: number, max: number): number | undefined {
  const number = Number(value)
  return value.trim() !== '' && Number.isFinite(number) && number >= min && number <= max ? number : undefined
}

export interface ExampleInput {
  adapter: AdapterId
  text: string
  lat?: number
  lon?: number
}

interface FormFields {
  adapterId: AdapterId
  text: string
  lat: string
  lon: string
  image: Attachment | undefined
  audio: Attachment | undefined
}

/** Out-of-range or non-numeric coordinates are dropped rather than sent. */
function toRequest(fields: FormFields): AnalyzeInput {
  return {
    adapter: fields.adapterId,
    text: fields.text,
    ...(fields.image ? { image: fields.image.data } : {}),
    ...(fields.audio ? { audio: fields.audio.data } : {}),
    lat: parseCoordinate(fields.lat, COORDINATES.LAT_MIN, COORDINATES.LAT_MAX),
    lon: parseCoordinate(fields.lon, COORDINATES.LON_MIN, COORDINATES.LON_MAX),
  }
}

function hasAnyInput(fields: FormFields): boolean {
  return fields.text.trim() !== '' || fields.image !== undefined || fields.audio !== undefined
}

const coordinateText = (value: number | undefined): string => (value === undefined ? '' : String(value))

/** Form state for the bundled UI. */
export function useAnalysisForm(initialAdapter: AdapterId) {
  const [adapterId, setAdapterId] = useState<AdapterId>(initialAdapter)
  const [text, setText] = useState('')
  const [lat, setLat] = useState('')
  const [lon, setLon] = useState('')
  const [image, setImage] = useState<Attachment | undefined>()
  const [audio, setAudio] = useState<Attachment | undefined>()
  const fields: FormFields = { adapterId, text, lat, lon, image, audio }
  function loadExample(example: ExampleInput): void {
    setAdapterId(example.adapter)
    setText(example.text)
    setLat(coordinateText(example.lat))
    setLon(coordinateText(example.lon))
  }
  const setters = { setAdapterId, setText, setLat, setLon, setImage, setAudio }
  return { ...fields, ...setters, request: toRequest(fields), hasInput: hasAnyInput(fields), loadExample }
}

export type AnalysisFormState = ReturnType<typeof useAnalysisForm>
