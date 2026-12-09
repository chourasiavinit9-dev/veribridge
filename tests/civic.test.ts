import { describe, expect, it, vi } from 'vitest'

import { buildCapXml, buildOpen311, capTimestamp, escapeXml } from '@/lib/adapters/civic/buildCivicPlan'
import type { CivicExtract } from '@/lib/adapters/civic/civicExtractSchema'
import { civicFloor } from '@/lib/adapters/civic/civicRules'
import {
  checkClaims,
  evidenceFromFactCheck,
  factCheckUrl,
  hasFalseVerdict,
} from '@/lib/adapters/civic/verifyCivicReport'
import { corroborateEarthquake, distanceKm, evidenceFromFeed } from '@/lib/adapters/civic/weatherThresholdCheck'

import { CIVIC_POTHOLE, NOW } from './test-doubles'

const extract: CivicExtract = {
  mediaText: '',
  incidentKind: 'flood',
  summary: 'Water <rising> & "fast"',
  locationText: 'Sector 9',
  severity: 'high',
  claims: [],
}

describe('CAP 1.2 draft', () => {
  it('escapes XML special characters in CAP text fields', () => {
    expect(escapeXml(`<a href="x">&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&apos;&lt;/a&gt;')
    expect(buildCapXml(extract, NOW, false)).toContain('Water &lt;rising&gt; &amp; &quot;fast&quot;')
  })

  it('uses a UTC offset without milliseconds, as CAP requires', () => {
    expect(capTimestamp(NOW)).toBe('2026-12-06T10:00:00+00:00')
  })

  it('stays in Draft status and maps severity, urgency and certainty', () => {
    const xml = buildCapXml(extract, NOW, false)
    expect(xml).toContain('<status>Draft</status>')
    expect(xml).toContain('<severity>Severe</severity>')
    expect(xml).toContain('<urgency>Immediate</urgency>')
    expect(xml).toContain('<certainty>Possible</certainty>')
    expect(xml).toContain('<areaDesc>Sector 9</areaDesc>')
  })

  it('writes Unknown severity and no area when location and severity are missing', () => {
    const xml = buildCapXml({ ...extract, severity: null, locationText: null }, NOW, true)
    expect(xml).toContain('<severity>Unknown</severity>')
    expect(xml).toContain('<certainty>Likely</certainty>')
    expect(xml).not.toContain('<area>')
  })

  it('generates a stable identifier for the same report and time', () => {
    expect(buildCapXml(extract, NOW, false)).toBe(buildCapXml(extract, NOW, false))
  })
})

describe('Open311 payload', () => {
  it('includes coordinates and address only when known', () => {
    expect(JSON.parse(buildOpen311(CIVIC_POTHOLE, 28.5, 77.3))).toEqual({
      service_code: 'pothole',
      description: CIVIC_POTHOLE.summary,
      address_string: CIVIC_POTHOLE.locationText,
      lat: 28.5,
      long: 77.3,
    })
    expect(JSON.parse(buildOpen311({ ...CIVIC_POTHOLE, locationText: null }))).not.toHaveProperty('lat')
  })
})

describe('civic emergency floor', () => {
  it('fires on imminent danger and points to 112', () => {
    const floor = civicFloor('People are trapped in the building collapse')
    expect(floor.emergency).toBe(true)
    expect(floor.actions[0]?.label).toContain('112')
  })

  it('raises no emergency for a pothole report', () => {
    expect(civicFloor('big pothole near the market').emergency).toBe(false)
  })
})

describe('fact-check mapping', () => {
  const rated = (rating: string) => ({
    claims: [{ claimReview: [{ publisher: { name: 'PIB' }, textualRating: rating }] }],
  })

  it('marks a false rating as a verified false verdict', () => {
    const evidence = evidenceFromFactCheck(rated('Misleading'), 0, 'claim')
    expect(evidence.verified).toBe(true)
    expect(hasFalseVerdict([evidence])).toBe(true)
  })

  it('does not treat a true rating as a false verdict', () => {
    expect(hasFalseVerdict([evidenceFromFactCheck(rated('True'), 0, 'claim')])).toBe(false)
  })

  it('reports no fact-check as unverified, never as true', () => {
    const evidence = evidenceFromFactCheck({}, 0, 'claim')
    expect(evidence.verified).toBe(false)
    expect(evidence.detail).toContain('does not make a claim true')
  })

  it('puts the claim in the query string, URL-encoded', () => {
    expect(factCheckUrl('a b&c', 'k')).toContain('query=a+b%26c')
  })

  it('reports a missing key as not configured and a failed lookup as unverified', async () => {
    expect((await checkClaims(async () => ({}), ['x'], undefined))[0]?.title).toBe('Fact check not configured')
    const failing = vi.fn(async () => {
      throw new Error('boom')
    })
    expect((await checkClaims(failing, ['x'], 'key'))[0]?.verified).toBe(false)
  })

  it('looks up at most three claims from one forward', async () => {
    const fetchJson = vi.fn(async () => ({}))
    await checkClaims(fetchJson, ['a', 'b', 'c', 'd', 'e'], 'key')
    expect(fetchJson).toHaveBeenCalledTimes(3)
  })
})

describe('USGS corroboration', () => {
  const feature = (lon: number, lat: number, mag: number | null) => ({
    properties: { mag },
    geometry: { coordinates: [lon, lat, 10] },
  })

  it('measures great-circle distance: zero for one point, over 1,100 km from Delhi to Mumbai', () => {
    expect(distanceKm(28.6, 77.2, 28.6, 77.2)).toBeCloseTo(0, 5)
    expect(distanceKm(28.6, 77.2, 19.07, 72.87)).toBeGreaterThan(1100)
  })

  it('counts nearby events and reports the strongest', () => {
    const evidence = evidenceFromFeed(
      { features: [feature(77.3, 28.7, 4.2), feature(77.1, 28.5, 5.6), feature(-120, 35, 6)] },
      28.6,
      77.2,
    )
    expect(evidence.value).toBe(2)
    expect(evidence.title).toContain('M5.6')
  })

  it('says so when nothing is nearby and flags unreadable feeds as unverified', () => {
    expect(evidenceFromFeed({ features: [feature(-120, 35, 6)] }, 28.6, 77.2).value).toBe(0)
    expect(evidenceFromFeed({ junk: 1 }, 28.6, 77.2).verified).toBe(false)
  })

  it('treats a failed feed request as unverified evidence', async () => {
    const failing = async (): Promise<unknown> => {
      throw new Error('down')
    }
    expect((await corroborateEarthquake(failing, 1, 1)).verified).toBe(false)
  })
})
