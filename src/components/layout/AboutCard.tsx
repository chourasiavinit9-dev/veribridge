// Short card explaining what VeriBridge is, with three counts.

import type { ReactNode } from 'react'

import { LIMITS } from '@/lib/constants'
import { listAdapters } from '@/lib/core/adapterRegistry'

const INPUT_KINDS = ['text', 'voice', 'photo', 'location'] as const

function Chip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <li className="chip">
      <strong>{children}</strong>
      <span>{label}</span>
    </li>
  )
}

/** "Who is…?" card from the design reference: what VeriBridge is, with live counts taken from the registry. */
export function AboutCard() {
  return (
    <section className="card card-blue about" aria-labelledby="about-heading">
      <h2 id="about-heading">What is VeriBridge?</h2>
      <p>
        A bridge between a person in a hurry and the systems that can help: clinics, emergency services, city desks. It
        never sends anything for you, and it says plainly what it could not verify.
      </p>
      <ul className="chips" aria-label="At a glance">
        <Chip label="domains">{listAdapters().length}</Chip>
        <Chip label="inputs">{INPUT_KINDS.length}</Chip>
        <Chip label="per file">{LIMITS.MEDIA_MB} MB</Chip>
      </ul>
      <p className="hint">Inputs: {INPUT_KINDS.join(', ')}.</p>
    </section>
  )
}
