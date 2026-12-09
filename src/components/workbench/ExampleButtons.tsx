// One-tap examples that fill the form.

import type { ExampleInput } from '@/hooks/useAnalysisForm'

/** One-tap, no-login demo inputs, one per kind of messy real-world input named in the problem statement. */
export const EXAMPLES: ReadonlyArray<{ label: string; input: ExampleInput }> = [
  {
    label: 'Messy medical history',
    input: {
      adapter: 'clinical',
      text:
        'papa 68, BP+sugar. tabs: Ecosprin 75 daily, Brufen 400 for knee since last week, ' +
        'Glycomet 500 twice. allergic penicillin. breathless on morning walk, lives near Anand ' +
        'Vihar',
      lat: 28.647,
      lon: 77.316,
    },
  },
  {
    label: 'Viral news forward',
    input: {
      adapter: 'civic',
      text:
        'FORWARDED MANY TIMES: Dam gates will open tonight at 2am!! Whole Sector 9 will flood, ' +
        'evacuate NOW, share with everyone',
    },
  },
  {
    label: 'Traffic accident',
    input: {
      adapter: 'civic',
      text: 'Truck overturned on NH48 near Manesar toll, two bikers injured and bleeding, traffic stuck for 3 km',
      lat: 28.354,
      lon: 76.937,
    },
  },
  {
    label: 'Weather emergency',
    input: {
      adapter: 'civic',
      text: 'Heavy rain since morning in Velachery, water entering ground floor homes, road under 2 feet of water',
      lat: 12.979,
      lon: 80.22,
    },
  },
]

export function ExampleButtons({ onPick }: { onPick: (input: ExampleInput) => void }) {
  return (
    <section id="examples" aria-labelledby="examples-heading" className="card card-white examples">
      <h2 id="examples-heading">Try an example</h2>
      <ul>
        {EXAMPLES.map((example) => (
          <li key={example.label}>
            <button type="button" className="secondary" onClick={() => onPick(example.input)}>
              {example.label}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
