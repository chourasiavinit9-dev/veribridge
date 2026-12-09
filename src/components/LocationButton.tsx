'use client'
// Button that fills the coordinates from the device location.

import { useDeviceLocation } from '@/hooks/useDeviceLocation'

/**
 * Fills latitude and longitude from the device, only when the person asks. Coordinates are used for weather, air and
 * quake checks.
 */
export function LocationButton({ onLocate }: { onLocate: (lat: number, lon: number) => void }) {
  const { message, locate } = useDeviceLocation(onLocate)
  return (
    <div>
      <button type="button" className="secondary" onClick={locate}>
        📍 Use my location
      </button>
      <p role="status" aria-live="polite" className="hint">
        {message}
      </p>
    </div>
  )
}
