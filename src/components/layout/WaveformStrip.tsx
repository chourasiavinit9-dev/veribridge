// Decorative waveform strip, hidden from assistive technology.

const BARS = Array.from({ length: 32 }, (_, index) => index)

/**
 * Decorative "now playing" strip echoing the reference design. Hidden from assistive technology; the real voice
 * controls are in the form.
 */
export function WaveformStrip() {
  return (
    <aside className="card card-lime wave" aria-hidden="true">
      <p className="wave-caption">
        speak
        <br />
        snap
        <br />
        type
      </p>
      <div className="wave-bars">
        {BARS.map((bar) => (
          <span key={bar} />
        ))}
      </div>
    </aside>
  )
}
