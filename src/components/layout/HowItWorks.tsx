// The three steps, Sense, Verify and Act, in plain words.

const STEPS: ReadonlyArray<{ title: string; detail: string }> = [
  {
    title: 'Sense',
    detail: 'Emergency rules run first, then Gemini turns text, voice and photos into structured facts.',
  },
  {
    title: 'Verify',
    detail: 'Drug tables, air quality, weather, earthquakes and fact-checks confirm or flag each claim.',
  },
  {
    title: 'Act',
    detail: 'You get ranked actions, a signed QR handoff and drafts of alerts, never anything sent for you.',
  },
]

/** The "Tasks" card of the reference design, used to explain the three stages. */
export function HowItWorks() {
  return (
    <section id="how" className="card card-lime how" aria-labelledby="how-heading">
      <h2 id="how-heading">How it works</h2>
      <ol className="steps">
        {STEPS.map((step) => (
          <li key={step.title}>
            <strong>{step.title}</strong>
            {step.detail}
          </li>
        ))}
      </ol>
    </section>
  )
}
