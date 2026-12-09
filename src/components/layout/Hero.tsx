// Opening card with the promise and the emergency call link.

import { EMERGENCY_NUMBERS } from '@/lib/constants'

import { Starburst } from './Starburst'

/** First card: the promise in one sentence, plus a one-tap call to the emergency number on phones. */
export function Hero() {
  return (
    <section className="card card-lime hero" aria-labelledby="hero-heading">
      <Starburst className="hero-star" />
      <h1 id="hero-heading">Turn a messy moment into verified actions</h1>
      <p>
        Type, dictate, photograph or record what is happening: medical history, a road accident, a flood, extreme heat
        or a viral forward. Gemini structures it, rules and public data sources verify it, and you get ranked actions
        you can trust.
      </p>
      <div className="hero-actions">
        <a className="pill pill-blue sos" href={`tel:${EMERGENCY_NUMBERS.UNIFIED}`}>
          🚨 In danger? Call {EMERGENCY_NUMBERS.UNIFIED}
        </a>
        <a className="pill pill-soft" href="#bridge">
          Start bridging
        </a>
      </div>
    </section>
  )
}
