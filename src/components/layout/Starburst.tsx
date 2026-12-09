// Decorative starburst graphic, hidden from assistive technology.

import { BRAND_COLORS } from '@/lib/constants'

const SPIKES = 12
const OUTER = 48
const INNER = 22
const CENTER = 50

/** Points of a star polygon: alternating outer and inner radii around the centre. */
function starPoints(): string {
  return Array.from({ length: SPIKES * 2 }, (_, index) => {
    const radius = index % 2 === 0 ? OUTER : INNER
    const angle = (Math.PI * index) / SPIKES - Math.PI / 2
    return `${(CENTER + radius * Math.cos(angle)).toFixed(1)},${(CENTER + radius * Math.sin(angle)).toFixed(1)}`
  }).join(' ')
}

const POINTS = starPoints()

/** Decorative burst, like the brand mark in the design reference. Hidden from assistive technology. */
export function Starburst({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <polygon points={POINTS} fill={BRAND_COLORS.BLUE} />
    </svg>
  )
}
