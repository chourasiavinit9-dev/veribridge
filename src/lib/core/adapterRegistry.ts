// The list of adapters, looked up by id.

import { civicAdapter } from '@/lib/adapters/civic/civicAdapter'
import { clinicalAdapter } from '@/lib/adapters/clinical/clinicalAdapter'

import type { AdapterManifest } from './adapterContract'
import type { AdapterId } from './bridgeSchemas'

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
