// Renders a plan and moves focus to its heading.

'use client'
import { useEffect, useRef } from 'react'

import type { Plan } from '@/lib/core/bridgeSchemas'

import { ArtifactView } from './ArtifactView'

const STATUS_LABELS: Record<Plan['status'], string> = {
  emergency: '🚨 Emergency: act now',
  act: '✅ Ready',
  review: '⚠️ Needs human review',
  degraded: '⚠️ AI unavailable: safety rules only',
}

function ActionList({ actions }: { actions: Plan['actions'] }) {
  return (
    <>
      <h3>Actions</h3>
      <ol>
        {actions.map((action) => (
          <li key={action.id}>
            <strong>{action.label}</strong>{' '}
            <span>({action.verified ? 'verified by rule or source' : 'not verified'})</span>
            <p>{action.detail}</p>
          </li>
        ))}
      </ol>
    </>
  )
}

function EvidenceList({ evidence }: { evidence: Plan['evidence'] }) {
  if (evidence.length === 0) return null
  return (
    <>
      <h3>Evidence</h3>
      <ul>
        {evidence.map((item) => (
          <li key={item.id}>
            <strong>{item.title}</strong>: {item.detail}{' '}
            <em>
              Source: {item.source} ({item.verified ? 'verified' : 'unverified'})
            </em>
          </li>
        ))}
      </ul>
    </>
  )
}

function Ledger({ plan }: { plan: Plan }) {
  const gates = plan.gates.map(
    (gate) => `${gate.name} p=${gate.probability.toFixed(2)} confidence=${gate.confidence.toFixed(2)}`,
  )
  return (
    <details>
      <summary>Glass-box ledger ({plan.ledger.length} steps)</summary>
      <ol>
        {plan.ledger.map((entry) => (
          <li key={entry.index}>
            {entry.ok ? 'OK' : 'Flag'} · {entry.stage} · {entry.source}: {entry.detail}
          </li>
        ))}
      </ol>
      {gates.length > 0 ? <p>Gates: {gates.join('; ')}</p> : null}
    </details>
  )
}

export function PlanView({ plan }: { plan: Plan }) {
  const heading = useRef<HTMLHeadingElement>(null)
  // Move keyboard and screen-reader focus to the new result so it is announced and reachable without hunting.
  useEffect(() => heading.current?.focus(), [plan])
  return (
    <section aria-labelledby="plan-heading" className={`plan plan-${plan.status}`}>
      <p className="status">{STATUS_LABELS[plan.status]}</p>
      <h2 id="plan-heading" ref={heading} tabIndex={-1}>
        {plan.headline}
      </h2>
      <ActionList actions={plan.actions} />
      <EvidenceList evidence={plan.evidence} />
      <ArtifactView artifacts={plan.artifacts} />
      <Ledger plan={plan} />
      <p className="disclaimer">{plan.disclaimer}</p>
    </section>
  )
}
