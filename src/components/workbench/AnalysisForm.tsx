'use client'
// The examples, the input form and the result region, wired to one analyze request.

import { ResultRegion } from '@/components/results/ResultRegion'
import { useAnalysisForm } from '@/hooks/useAnalysisForm'
import { useAnalyzeRequest } from '@/hooks/useAnalyzeRequest'

import type { AdapterOption } from './AdapterPicker'
import { BridgeForm } from './BridgeForm'
import { ExampleButtons } from './ExampleButtons'

export function AnalysisForm({ adapters }: { adapters: readonly AdapterOption[] }) {
  const form = useAnalysisForm(adapters[0]?.id ?? 'clinical')
  const { state, submit } = useAnalyzeRequest()
  return (
    <>
      <ExampleButtons onPick={form.loadExample} />
      <BridgeForm
        adapters={adapters}
        form={form}
        busy={state.phase === 'loading'}
        onSubmit={() => void submit(form.request)}
      />
      <ResultRegion state={state} />
    </>
  )
}
