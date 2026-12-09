import { ID_HEX_CHARS } from '../../constants'
import { contentHash } from '../../contentCache'
import type { PlanDraft, PlanInput } from '../../core/adapterContract'
import type { Action, Artifacts, Evidence } from '../../core/bridgeSchemas'
import { CIVIC_ADVICE } from '../../data/civicSafetyAdvice'
import type { CivicExtract } from './civicExtractSchema'
import { hasFalseVerdict } from './verifyCivicReport'

/* The civic plan: fixed safety advice, the hold or report action, and the CAP 1.2 or Open311 draft. Nothing is sent. */

export function adviceFor(kind: CivicExtract['incidentKind']): Action[] {
  const advice = CIVIC_ADVICE[kind]
  return advice ? [{ id: `advice-${kind}`, verified: true, evidenceIds: [], ...advice }] : []
}

/** Hold a forward: "do not forward" when a fact-check rates it false, otherwise "wait for an official source". */
function holdAction(evidence: readonly Evidence[], refuted: boolean): Action {
  return {
    id: 'act-hold',
    kind: refuted ? 'avoid' : 'verify',
    label: refuted ? 'Do not forward this message' : 'Do not forward until an official source confirms it',
    detail: 'Check PIB Fact Check or your state disaster management authority before sharing.',
    verified: refuted,
    evidenceIds: evidence.filter((item) => item.kind === 'fact-check').map((item) => item.id),
  }
}

/** Pass the prepared draft to the right authority; VeriBridge never sends it. */
function reportAction(evidence: readonly Evidence[], hazard: boolean): Action {
  return {
    id: 'act-report',
    kind: 'report',
    label: hazard
      ? 'Pass the prepared CAP alert to your district disaster management authority'
      : 'File the prepared Open311 request with your city',
    detail: 'VeriBridge prepares this draft but does not send it. A person or authority must review and submit it.',
    verified: true,
    evidenceIds: evidence.map((item) => item.id),
  }
}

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

/** Hazards get a CAP alert draft for the disaster authority; everything else gets an Open311 service request draft. */
const HAZARD_KINDS: ReadonlySet<CivicExtract['incidentKind']> = new Set([
  'flood',
  'fire',
  'earthquake',
  'accident',
  'heat',
])

const isHazard = (kind: CivicExtract['incidentKind']): boolean => HAZARD_KINDS.has(kind)

/** A CAP 1.2 alert draft for hazards, an Open311 service request draft for everything else. Nothing is sent. */
function incidentArtifacts(input: PlanInput<CivicExtract>): Pick<Artifacts, 'capXml'> | Pick<Artifacts, 'open311'> {
  if (!isHazard(input.extract.incidentKind)) return { open311: buildOpen311(input.extract, input.lat, input.lon) }
  const corroborated = input.evidence.some((item) => item.verified && item.corroborates === true)
  return { capXml: buildCapXml(input.extract, input.now, corroborated) }
}

function rumorPlan(evidence: readonly Evidence[]): PlanDraft {
  const refuted = hasFalseVerdict(evidence)
  return {
    headline: refuted
      ? 'This claim matches a published fact-check rating it false or misleading.'
      : 'This is an unverified claim. Hold it until confirmed.',
    actions: [holdAction(evidence, refuted)],
    artifacts: {},
  }
}

function incidentPlan(input: PlanInput<CivicExtract>): PlanDraft {
  const hazard = isHazard(input.extract.incidentKind)
  const draftName = hazard ? 'CAP alert' : 'service request'
  return {
    headline: `${input.extract.summary} A draft ${draftName} is ready for review.`,
    actions: [...adviceFor(input.extract.incidentKind), reportAction(input.evidence, hazard)],
    artifacts: incidentArtifacts(input),
  }
}

/** Forwards are held; first-hand reports get safety advice and a draft for the authority. */
export function buildCivicPlan(input: PlanInput<CivicExtract>): PlanDraft {
  return input.extract.incidentKind === 'rumor' ? rumorPlan(input.evidence) : incidentPlan(input)
}
