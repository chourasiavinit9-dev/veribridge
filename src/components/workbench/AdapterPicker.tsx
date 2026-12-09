// Radio choice of what kind of input is being sent.

import { useId } from 'react'

import type { AdapterId } from '@/lib/core/bridgeSchemas'

export interface AdapterOption {
  id: AdapterId
  label: string
  description: string
  placeholder: string
}

interface AdapterPickerProps {
  adapters: readonly AdapterOption[]
  selected: AdapterId
  onSelect: (id: AdapterId) => void
}

export function AdapterPicker({ adapters, selected, onSelect }: AdapterPickerProps) {
  const helpId = useId()
  const current = adapters.find((option) => option.id === selected)
  return (
    <>
      <fieldset aria-describedby={helpId}>
        <legend>What are you sending?</legend>
        {adapters.map((option) => (
          <label key={option.id} className="choice">
            <input
              type="radio"
              name="adapter"
              value={option.id}
              checked={option.id === selected}
              onChange={() => onSelect(option.id)}
            />
            {option.label}
          </label>
        ))}
      </fieldset>
      <p id={helpId}>{current?.description}</p>
    </>
  )
}
