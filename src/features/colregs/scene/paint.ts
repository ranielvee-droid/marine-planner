import type { LightColour } from '@/domain/study'

import type { Paint } from './hulls'

const PAINT: Record<Paint, string> = {
  hull: 'var(--color-ship-hull)',
  boot: 'var(--color-ship-boot)',
  deck: 'var(--color-ship-deck)',
  house: 'var(--color-ship-house)',
  gear: 'var(--color-ship-gear)',
  funnel: 'var(--color-ship-funnel)',
  glass: 'var(--color-ship-glass)',
  sail: 'var(--color-ship-house)',
}

/** The colour of a face by day; `shade` (0 to 1) darkens the sides turned from the light. */
export const dayPaint = (paint: Paint, shade: number): string => `color-mix(in oklab, var(--color-ship-shade) ${Math.round(shade * 34)}%, ${PAINT[paint]})`
/** The same face as a dark outline against the night sky. */
export const nightPaint = (paint: Paint, shade: number): string => `color-mix(in oklab, var(--color-night-low) ${Math.round((paint === 'house' || paint === 'gear' || paint === 'sail' ? 62 : 40) - shade * 26)}%, var(--color-night))`

export const LIGHT_VAR: Record<LightColour, string> = { red: 'var(--color-light-red)', white: 'var(--color-light-white)', green: 'var(--color-light-green)', yellow: 'var(--color-light-yellow)' }
export const LIGHT_COLOURS = Object.keys(LIGHT_VAR) as LightColour[]
