'use client'
import { useState } from 'react'

import { COORDINATE_DECIMALS, LIMITS } from '@/lib/constants'

/** Asks the device for its position only when called; the result message is meant for a polite live region. */
export function useDeviceLocation(onLocate: (lat: number, lon: number) => void): {
  message: string
  locate: () => void
} {
  const [message, setMessage] = useState('')
  function locate(): void {
    if (!('geolocation' in navigator)) {
      setMessage('Location is not available in this browser. You can type coordinates instead.')
      return
    }
    setMessage('Finding your location…')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const round = (value: number): number => Number(value.toFixed(COORDINATE_DECIMALS.DEVICE))
        onLocate(round(position.coords.latitude), round(position.coords.longitude))
        setMessage('Location added.')
      },
      () => setMessage('Location permission was not given. You can type coordinates instead.'),
      { timeout: LIMITS.LOCATION_TIMEOUT_MS, maximumAge: LIMITS.LOCATION_MAX_AGE_MS },
    )
  }
  return { message, locate }
}
