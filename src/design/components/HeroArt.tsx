import type { SVGProps } from 'react'

import { cn } from '../cn'

/**
 * Own line art for the blue surfaces: a compass rose over three swells, drawn in one weight of
 * `hero-line` (white at low strength). Decorative, never behind small text: callers place it in a corner.
 */
export function HeroArt({ className, ...rest }: SVGProps<SVGSVGElement>) {
  const ticks = Array.from({ length: 36 }, (_, i) => i * 10)
  return (
    <svg viewBox="0 0 240 240" fill="none" aria-hidden focusable="false" className={cn('pointer-events-none absolute text-hero-line', className)} {...rest}>
      <g stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <circle cx={120} cy={120} r={104} />
        <circle cx={120} cy={120} r={84} />
        {ticks.map((deg) => (
          <path key={deg} d={deg % 90 === 0 ? 'M120 16v20' : deg % 30 === 0 ? 'M120 16v13' : 'M120 16v7'} transform={`rotate(${deg} 120 120)`} />
        ))}
        {/* Four long points, then four short ones between them. */}
        {[0, 90, 180, 270].map((deg) => (
          <path key={deg} d="M120 44 133 107 120 120 107 107Z" transform={`rotate(${deg} 120 120)`} />
        ))}
        {[45, 135, 225, 315].map((deg) => (
          <path key={deg} d="M120 72 128 104M120 72 112 104" transform={`rotate(${deg} 120 120)`} />
        ))}
      </g>
      <path d="M120 44 133 107 120 120Z" fill="currentColor" />
      <circle cx={120} cy={120} r={6} fill="currentColor" />
    </svg>
  )
}

/** Three long swells for the foot of a blue surface. Decorative. */
export function HeroWaves({ className, ...rest }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 600 90" preserveAspectRatio="none" fill="none" aria-hidden focusable="false" className={cn('pointer-events-none absolute text-hero-line', className)} {...rest}>
      {[18, 42, 66].map((y, i) => (
        <path
          key={y}
          d={`M${-40 * i} ${y}c50-22 100-22 150 0s100 22 150 0 100-22 150 0 100 22 150 0 100-22 150 0`}
          stroke="currentColor"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
          strokeLinecap="round"
        />
      ))}
    </svg>
  )
}
