import { useId } from 'react'

import { type VesselVariant, litLights } from '@/domain/colregs/vessels'
import { cn } from '@/design/cn'

import { Glow, GlowDefs } from './Glow'
import { toScreen } from './hulls'

/** The lights of a vessel on a small night tile, for lists. Decoration: the row names her. */
export function LightGlyph({ variant, aspect = 30, className }: { variant: VesselVariant; aspect?: number; className?: string }) {
  const id = useId()
  const points = litLights(variant.lights, aspect)
    .filter((l) => l.name !== 'deck')
    .map((l) => ({ ...toScreen(l, aspect), colour: l.colour }))
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)]
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  // Drawn as large as the tile allows, so two lights close together stay apart.
  const scale = 26 / Math.max(x1 - x0, y1 - y0, 9)
  return (
    <span aria-hidden className={cn('block size-12 shrink-0 overflow-hidden rounded-tile bg-night', className)}>
      <svg viewBox="-24 -24 48 48" className="size-full">
        <defs>
          <GlowDefs id={id} />
        </defs>
        {points.map((p, i) => (
          <g key={i} transform={`translate(${((p.x - (x0 + x1) / 2) * scale).toFixed(1)} ${((p.y - (y0 + y1) / 2) * scale).toFixed(1)})`}>
            <Glow id={id} colour={p.colour} r={2.4} />
          </g>
        ))}
      </svg>
    </span>
  )
}
