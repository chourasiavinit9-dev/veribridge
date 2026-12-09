'use client'
// Asks the device for its position and says what went wrong if it cannot.

import { useState } from 'react'

import { COORDINATE_DECIMALS, LIMITS } from '@/lib/constants'

const TYPE_INSTEAD = 'You can type coordinates instead.'

/** What the person can do about each way a browser can fail to give a position. */
const MESSAGES = {
  unsupported: `Location is not available in this browser. ${TYPE_INSTEAD}`,
  insecure: `Location only works on a secure address: https, or localhost on this computer. ${TYPE_INSTEAD}`,
  denied:
    "Location permission was not given. Allow location for this site in your browser's address bar, " +
    'or type coordinates instead.',
  unavailable:
    'This device could not work out where it is. Check that location services are on for your browser ' +
    `(on a Mac: System Settings, Privacy & Security, Location Services). ${TYPE_INSTEAD}`,
  timeout: `Finding your location took too long. Try again. ${TYPE_INSTEAD}`,
} as const

function failureMessage(error: GeolocationPositionError): string {
  if (error.code === error.TIMEOUT) return MESSAGES.timeout
  if (error.code === error.POSITION_UNAVAILABLE) return MESSAGES.unavailable
  return MESSAGES.denied
}

/** Asks the device for its position only when called; the result message is meant for a polite live region. */
export function useDeviceLocation(onLocate: (lat: number, lon: number) => void): {
  message: string
  locate: () => void
} {
  const [message, setMessage] = useState('')
  function locate(): void {
    if (!('geolocation' in navigator)) return setMessage(MESSAGES.unsupported)
    // Browsers refuse location on plain http (other than localhost). jsdom leaves this undefined, so only false counts.
    if (globalThis.isSecureContext === false) return setMessage(MESSAGES.insecure)
    setMessage('Finding your location…')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const round = (value: number): number => Number(value.toFixed(COORDINATE_DECIMALS.DEVICE))
        onLocate(round(position.coords.latitude), round(position.coords.longitude))
        setMessage('Location added.')
      },
      (error) => setMessage(failureMessage(error)),
      { timeout: LIMITS.LOCATION_TIMEOUT_MS, maximumAge: LIMITS.LOCATION_MAX_AGE_MS },
    )
  }
  return { message, locate }
}
