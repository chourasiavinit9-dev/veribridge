import { listAdapters } from '@/lib/core/registry'
import { LIMITS } from '@/lib/constants'

const INPUT_KINDS = ['text', 'voice', 'photo', 'location'] as const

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
        <li className="chip">
          <strong>{listAdapters().length}</strong>
          <span>domains</span>
        </li>
        <li className="chip">
          <strong>{INPUT_KINDS.length}</strong>
          <span>inputs</span>
        </li>
        <li className="chip">
          <strong>{Math.round(LIMITS.MEDIA_BYTES / 1_000_000)} MB</strong>
          <span>per file</span>
        </li>
      </ul>
      <p className="hint">Inputs: {INPUT_KINDS.join(', ')}.</p>
    </section>
  )
}
