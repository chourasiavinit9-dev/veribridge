import type { PlanDraft, PlanInput } from '../../core/adapterContract'
import type { Action, Artifacts, Evidence } from '../../core/bridgeSchemas'
import { CIVIC_ADVICE } from '../../data/civicSafetyAdvice'
import type { CivicExtract } from './civicExtractSchema'
import { buildCapXml, buildOpen311 } from './dispatchDrafts'
import { hasFalseVerdict } from './factCheckLookup'

/* The civic plan: fixed safety advice, the hold or report action, and which draft goes to the authority. */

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
