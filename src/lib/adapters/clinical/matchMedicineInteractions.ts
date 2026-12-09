// Maps drug names to generics and finds known interactions between them.

import { BRAND_ALIASES, type Interaction, INTERACTIONS } from '@/lib/data/drugInteractions'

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
