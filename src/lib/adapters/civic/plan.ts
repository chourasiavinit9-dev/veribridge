import type { PlanDraft, PlanInput } from '../../core/adapter'
import type { Evidence } from '../../core/types'
import { holdAction, reportAction } from './actions'
import { adviceFor } from './advice'
import { incidentArtifacts, isHazard } from './artifacts'
import { hasFalseVerdict } from './factcheck'
import type { CivicExtract } from './schema'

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
export function planCivic(input: PlanInput<CivicExtract>): PlanDraft {
  return input.extract.incidentKind === 'rumor' ? rumorPlan(input.evidence) : incidentPlan(input)
}
