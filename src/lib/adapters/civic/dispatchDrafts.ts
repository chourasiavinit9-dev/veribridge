// Builds the CAP 1.2 alert and the Open311 request drafts. Nothing is sent.

import { ID_HEX_CHARS } from '@/lib/constants'
import { contentHash } from '@/lib/contentCache'

import type { CivicExtract } from './civicExtractSchema'

type IncidentKind = CivicExtract['incidentKind']

const CAP_CATEGORY: Record<IncidentKind, string> = {
  flood: 'Met',
  fire: 'Fire',
  earthquake: 'Geo',
  accident: 'Transport',
  traffic: 'Transport',
  heat: 'Met',
  outage: 'Infra',
  pothole: 'Infra',
  rumor: 'Other',
  other: 'Other',
}
const CAP_SEVERITY = { high: 'Severe', medium: 'Moderate', low: 'Minor' } as const

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** CAP 1.2 requires an explicit UTC offset and no milliseconds. */
export function capTimestamp(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, '+00:00')
}

/** The CAP `<info>` block: category, event, urgency, severity, certainty, headline, description and area. */
function capInfoLines(extract: CivicExtract, corroborated: boolean): string[] {
  return [
    '<info>',
    `<category>${CAP_CATEGORY[extract.incidentKind]}</category>`,
    `<event>${escapeXml(extract.incidentKind)}</event>`,
    `<urgency>${extract.severity === 'high' ? 'Immediate' : 'Expected'}</urgency>`,
    `<severity>${extract.severity ? CAP_SEVERITY[extract.severity] : 'Unknown'}</severity>`,
    `<certainty>${corroborated ? 'Likely' : 'Possible'}</certainty>`,
    `<headline>${escapeXml(extract.summary)}</headline>`,
    `<description>${escapeXml(extract.summary)}</description>`,
    ...(extract.locationText ? [`<area><areaDesc>${escapeXml(extract.locationText)}</areaDesc></area>`] : []),
    '</info>',
  ]
}

/**
 * OASIS CAP 1.2 alert in Draft status. It is a prepared artifact for an authority to review and publish;
 * VeriBridge never transmits it. `corroborated` raises certainty from Possible to Likely.
 */
export function buildCapXml(extract: CivicExtract, now: Date, corroborated: boolean): string {
  const identifier = `VB-${contentHash('cap', extract.summary, now.toISOString()).slice(0, ID_HEX_CHARS.CAP_ALERT)}`
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">',
    `<identifier>${identifier}</identifier>`,
    '<sender>veribridge@draft.invalid</sender>',
    `<sent>${capTimestamp(now)}</sent>`,
    '<status>Draft</status>',
    '<msgType>Alert</msgType>',
    '<scope>Public</scope>',
    ...capInfoLines(extract, corroborated),
    '</alert>',
  ].join('\n')
}

/** Open311 GeoReport v2 request body. `service_code` is a placeholder: each city defines its own codes. */
export function buildOpen311(extract: CivicExtract, lat?: number, lon?: number): string {
  return JSON.stringify({
    service_code: extract.incidentKind,
    description: extract.summary,
    ...(extract.locationText ? { address_string: extract.locationText } : {}),
    ...(lat !== undefined && lon !== undefined ? { lat, long: lon } : {}),
  })
}
