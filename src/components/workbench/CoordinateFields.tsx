// Latitude and longitude inputs.

import { useId } from 'react'

interface FieldProps {
  label: string
  value: string
  onChange: (value: string) => void
}

function CoordinateField({ label, value, onChange }: FieldProps) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input id={id} inputMode="decimal" value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  )
}

interface CoordinateFieldsProps {
  lat: string
  lon: string
  onLat: (value: string) => void
  onLon: (value: string) => void
}

/** Optional location, used for the air-quality and earthquake lookups. */
export function CoordinateFields({ lat, lon, onLat, onLon }: CoordinateFieldsProps) {
  return (
    <div className="row">
      <CoordinateField label="Latitude (optional)" value={lat} onChange={onLat} />
      <CoordinateField label="Longitude (optional)" value={lon} onChange={onLon} />
    </div>
  )
}
