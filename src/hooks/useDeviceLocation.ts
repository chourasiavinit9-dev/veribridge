'use client'
import { useState } from 'react'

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
        onLocate(Number(position.coords.latitude.toFixed(4)), Number(position.coords.longitude.toFixed(4)))
        setMessage('Location added.')
      },
      () => setMessage('Location permission was not given. You can type coordinates instead.'),
      { timeout: 10_000, maximumAge: 300_000 },
    )
  }
  return { message, locate }
}
