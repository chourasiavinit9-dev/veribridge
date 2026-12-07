import type { PlanDraft, PlanInput } from '../../core/adapter'
import { clinicalActions } from './actions'
import { handoffArtifacts } from './artifacts'
import { isInteraction } from './evidence'
import type { ClinicalExtract } from './schema'

function headline(interactionCount: number): string {
  if (interactionCount === 0) return 'No known interaction found in the seed table. This is not a safety guarantee.'
  return `${interactionCount} medicine interaction(s) need a professional check.`
}

export async function planClinical(input: PlanInput<ClinicalExtract>): Promise<PlanDraft> {
  const actions = clinicalActions(input.extract, input.evidence)
  const artifacts = await handoffArtifacts(input.extract, input.evidence, input.now)
  return { headline: headline(input.evidence.filter(isInteraction).length), actions, artifacts }
}
