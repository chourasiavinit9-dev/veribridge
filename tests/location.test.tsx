import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useDeviceLocation } from '@/hooks/useDeviceLocation'

afterEach(() => vi.unstubAllGlobals())

/** A complete, typed stand-in for the error a browser passes to the geolocation failure callback. */
const positionError = (code: number): GeolocationPositionError => ({
  code,
  message: 'refused',
  PERMISSION_DENIED: 1,
  POSITION_UNAVAILABLE: 2,
  TIMEOUT: 3,
})

function failWith(code: number): ReturnType<typeof vi.fn> {
  const getCurrentPosition = vi.fn((_ok: PositionCallback, fail: PositionErrorCallback) => fail(positionError(code)))
  vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition } })
  return getCurrentPosition
}

function locate(): string {
  const { result } = renderHook(() => useDeviceLocation(vi.fn()))
  act(() => result.current.locate())
  return result.current.message
}

describe('device location messages say what went wrong and what to do', () => {
  it('points to location services when the device cannot find its position', () => {
    failWith(2)
    expect(locate()).toMatch(/location services are on for your browser/i)
  })

  it('suggests trying again when finding the position takes too long', () => {
    failWith(3)
    expect(locate()).toMatch(/took too long\. Try again/i)
  })

  it('tells the person how to allow location when permission is refused', () => {
    failWith(1)
    expect(locate()).toMatch(/permission was not given\. Allow location for this site/i)
  })

  it('explains the secure-address rule on plain http, without asking the browser at all', () => {
    const getCurrentPosition = failWith(1)
    vi.stubGlobal('isSecureContext', false)
    expect(locate()).toMatch(/only works on a secure address/i)
    expect(getCurrentPosition).not.toHaveBeenCalled()
  })
})
