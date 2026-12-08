import type { SEVERITIES } from '../../constants'

type Severity = (typeof SEVERITIES)[number]

export interface Interaction {
  drugs: readonly [string, string]
  severity: Severity
  note: string
}

/** Brand or local names mapped to generic names. A curated sample, not a drug database. */
const BRAND_ALIASES: Readonly<Record<string, string>> = {
  crocin: 'paracetamol',
  dolo: 'paracetamol',
  calpol: 'paracetamol',
  ecosprin: 'aspirin',
  disprin: 'aspirin',
  brufen: 'ibuprofen',
  glycomet: 'metformin',
  lipitor: 'atorvastatin',
  zocor: 'simvastatin',
  viagra: 'sildenafil',
  coumadin: 'warfarin',
  warf: 'warfarin',
  zoloft: 'sertraline',
  ultram: 'tramadol',
  plavix: 'clopidogrel',
  nitroglycerine: 'nitroglycerin',
  gtn: 'nitroglycerin',
}

/**
 * Curated seed of widely documented interactions. It is NOT exhaustive: a missing pair never means a combination is
 * safe.
 * Extend it or load a licensed dataset (see ARCHITECTURE.md, "Adding an adapter") without changing the adapter.
 */
const INTERACTIONS: readonly Interaction[] = [
  { drugs: ['warfarin', 'aspirin'], severity: 'major', note: 'Higher risk of serious bleeding.' },
  { drugs: ['warfarin', 'ibuprofen'], severity: 'major', note: 'Higher risk of serious bleeding.' },
  {
    drugs: ['sildenafil', 'nitroglycerin'],
    severity: 'contraindicated',
    note: 'Can cause a dangerous drop in blood pressure.',
  },
  { drugs: ['tramadol', 'sertraline'], severity: 'major', note: 'Risk of serotonin syndrome and seizures.' },
  {
    drugs: ['simvastatin', 'clarithromycin'],
    severity: 'contraindicated',
    note: 'Raises statin levels; risk of severe muscle damage.',
  },
  { drugs: ['lisinopril', 'spironolactone'], severity: 'major', note: 'Risk of dangerously high potassium.' },
  { drugs: ['methotrexate', 'ibuprofen'], severity: 'major', note: 'May raise methotrexate toxicity.' },
  {
    drugs: ['aspirin', 'ibuprofen'],
    severity: 'moderate',
    note: 'Ibuprofen can blunt aspirin heart protection and add stomach bleeding risk.',
  },
  { drugs: ['clopidogrel', 'omeprazole'], severity: 'moderate', note: 'Omeprazole can reduce clopidogrel activation.' },
  {
    drugs: ['amlodipine', 'simvastatin'],
    severity: 'moderate',
    note: 'Simvastatin dose should be limited with amlodipine.',
  },
  { drugs: ['sertraline', 'ibuprofen'], severity: 'moderate', note: 'Higher risk of stomach bleeding.' },
]

export function normaliseDrug(name: string): string {
  // The first word only: "Ecosprin 75 mg" and "ecosprin-75" both become "ecosprin".
  const key = name
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .trim()
    .split(/\s+/, 1)
    .join('')
  return BRAND_ALIASES[key] ?? key
}

function matches(interaction: Interaction, a: string, b: string): boolean {
  const [first, second] = interaction.drugs
  return (first === a && second === b) || (first === b && second === a)
}

/** Every known interaction between distinct drugs in the list, each reported once. */
export function findInteractions(names: readonly string[]): Interaction[] {
  const generics = [...new Set(names.map(normaliseDrug).filter((name) => name.length > 0))]
  return generics.flatMap((a, index) =>
    generics
      .slice(index + 1)
      .flatMap((b) => INTERACTIONS.filter((interaction) => matches(interaction, a, b)).slice(0, 1)),
  )
}
