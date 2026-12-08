/** WCAG 2.x relative luminance and contrast ratio, for colours read from computed styles (`rgb()` or `rgba()`). */

const SRGB = { MAX: 255, LINEAR_BELOW: 0.03928, LINEAR_DIVISOR: 12.92, OFFSET: 0.055, SCALE: 1.055, GAMMA: 2.4 }
const WEIGHTS = { red: 0.2126, green: 0.7152, blue: 0.0722 }
/** Added to both luminances so black on black is 1:1, not undefined. */
const FLARE = 0.05

function channels(color: string): number[] {
  const inside = color.slice(color.indexOf('(') + 1, color.indexOf(')'))
  return inside.split(/[\s,/]+/).map(Number)
}

function linear(value = 0): number {
  const unit = value / SRGB.MAX
  return unit <= SRGB.LINEAR_BELOW ? unit / SRGB.LINEAR_DIVISOR : ((unit + SRGB.OFFSET) / SRGB.SCALE) ** SRGB.GAMMA
}

function luminance(color: string): number {
  const [red, green, blue] = channels(color)
  return WEIGHTS.red * linear(red) + WEIGHTS.green * linear(green) + WEIGHTS.blue * linear(blue)
}

export function contrastRatio(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a)
  return ((light ?? 0) + FLARE) / ((dark ?? 0) + FLARE)
}
