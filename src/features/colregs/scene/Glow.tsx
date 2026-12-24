import type { LightColour } from '@/domain/study'

import { LIGHT_COLOURS, LIGHT_VAR } from './paint'

/** The halo of a light in each colour, as gradients: a blur filter would cost far more to draw. */
export function GlowDefs({ id }: { id: string }) {
  return (
    <>
      {LIGHT_COLOURS.map((colour) => (
        <radialGradient key={colour} id={`${id}-${colour}`}>
          <stop offset="0" stopColor={LIGHT_VAR[colour]} stopOpacity={0.62} />
          <stop offset="0.28" stopColor={LIGHT_VAR[colour]} stopOpacity={0.24} />
          <stop offset="1" stopColor={LIGHT_VAR[colour]} stopOpacity={0} />
        </radialGradient>
      ))}
    </>
  )
}

/** One light, around (0, 0) unless placed: `r` is the radius of its bright core. `id` is that of the `GlowDefs` in the same drawing. */
export function Glow({ id, colour, r, x = 0, y = 0 }: { id: string; colour: LightColour; r: number; x?: number; y?: number }) {
  return (
    <>
      <circle cx={x} cy={y} r={r * 5.5} fill={`url(#${id}-${colour})`} />
      <circle cx={x} cy={y} r={r} fill={LIGHT_VAR[colour]} />
    </>
  )
}
