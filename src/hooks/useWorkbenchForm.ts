'use client'
import { useState } from 'react'
import type { Attachment } from '@/lib/client/files'
import type { AdapterId, AnalyzeInput } from '@/lib/core/types'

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

/** Form state for the bundled UI. Out-of-range or non-numeric coordinates are dropped rather than sent. */
export function useWorkbenchForm(initialAdapter: AdapterId) {
  const [adapterId, setAdapterId] = useState<AdapterId>(initialAdapter)
  const [text, setText] = useState('')
  const [lat, setLat] = useState('')
  const [lon, setLon] = useState('')
  const [image, setImage] = useState<Attachment | undefined>()
  const [audio, setAudio] = useState<Attachment | undefined>()
  const request: AnalyzeInput = {
    adapter: adapterId,
    text,
    ...(image ? { image: image.data } : {}),
    ...(audio ? { audio: audio.data } : {}),
    lat: parseCoordinate(lat, -90, 90),
    lon: parseCoordinate(lon, -180, 180),
  }
  const hasInput = text.trim() !== '' || image !== undefined || audio !== undefined
  function loadExample(example: ExampleInput): void {
    setAdapterId(example.adapter)
    setText(example.text)
    setLat(example.lat === undefined ? '' : String(example.lat))
    setLon(example.lon === undefined ? '' : String(example.lon))
  }
  return {
    adapterId,
    setAdapterId,
    text,
    setText,
    lat,
    setLat,
    lon,
    setLon,
    image,
    setImage,
    audio,
    setAudio,
    request,
    hasInput,
    loadExample,
  }
}

export type WorkbenchForm = ReturnType<typeof useWorkbenchForm>
