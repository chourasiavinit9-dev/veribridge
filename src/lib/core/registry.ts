import { civicAdapter } from '../adapters/civic'
import { clinicalAdapter } from '../adapters/clinical'
import type { AdapterManifest } from './adapter'
import type { AdapterId } from './types'

const ADAPTERS: Readonly<Record<AdapterId, AdapterManifest>> = {
  clinical: clinicalAdapter,
  civic: civicAdapter,
}

/** Adding a domain = writing one adapter and registering it here. The pipeline does not change. */
export function getAdapter(id: AdapterId): AdapterManifest {
  return ADAPTERS[id]
}

export function listAdapters(): Array<Pick<AdapterManifest, 'id' | 'label' | 'description' | 'placeholder'>> {
  return Object.values(ADAPTERS).map(({ id, label, description, placeholder }) => ({
    id,
    label,
    description,
    placeholder,
  }))
}
