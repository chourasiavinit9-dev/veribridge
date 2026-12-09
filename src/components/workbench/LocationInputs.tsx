// Coordinate fields plus the use-my-location button.

import type { AnalysisFormState } from '@/hooks/useAnalysisForm'

import { CoordinateFields } from './CoordinateFields'
import { LocationButton } from './LocationButton'

export function LocationInputs({ form }: { form: AnalysisFormState }) {
  return (
    <>
      <CoordinateFields lat={form.lat} lon={form.lon} onLat={form.setLat} onLon={form.setLon} />
      <LocationButton
        onLocate={(lat, lon) => {
          form.setLat(String(lat))
          form.setLon(String(lon))
        }}
      />
    </>
  )
}
