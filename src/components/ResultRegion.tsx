'use client'
import dynamic from 'next/dynamic'
import type { BridgeState } from '@/hooks/useVeriBridge'

/** The result view (with QR and ledger) loads only after the first answer arrives. */
const PlanView = dynamic(() => import('./PlanView').then((module) => module.PlanView), {
  loading: () => <p role="status">Preparing result…</p>,
})

/** Announces loading politely, errors assertively, and renders the plan when it is ready. */
export function ResultRegion({ state }: { state: BridgeState }) {
  return (
    <div className="result">
      <div role="status" aria-live="polite" aria-atomic="true">
        {state.phase === 'loading' ? (
          <span className="loading-pill">
            Checking and verifying…{' '}
            <span className="dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </span>
        ) : (
          ''
        )}
      </div>
      {state.phase === 'error' ? (
        <div role="alert" className="error">
          {state.message}
        </div>
      ) : null}
      {state.phase === 'done' ? <PlanView plan={state.plan} /> : null}
    </div>
  )
}
