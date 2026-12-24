import type { ReactNode, SVGProps } from 'react'

import { cn } from '@/design/cn'
import type { HullId } from '@/domain/colregs/vessels'

import { lengthOf, planPath } from '../../scene/hulls'
import { delay } from './delay'


const TONES = { sea: 'bg-chart-sea', land: 'bg-chart-land', night: 'bg-night', plain: 'bg-accent-muted' }

export interface PicProps {
  /** What the picture shows, in words. */
  label: string
  height?: number
  tone?: keyof typeof TONES
  className?: string
  children: ReactNode
}

/** A picture of a rule card, 360 wide; it grows with the card up to a size where its lines still look fine. */
export function Pic({ label, height = 220, tone = 'sea', className, children }: PicProps) {
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 360 ${height}`} className={cn('mx-auto block w-full max-w-[560px] rounded-inner', TONES[tone], className)}>
      {children}
    </svg>
  )
}

export interface PlanShipProps {
  x: number
  y: number
  course: number
  tone?: 'own' | 'other'
  /** Length in units of the picture. */
  size?: number
  hull?: HullId
  /** Drawn in the coordinates of the ship, bow up, in units of the picture. */
  children?: ReactNode
}

/** A ship from above, lying on her course. */
export function PlanShip({ x, y, course, tone = 'own', size = 38, hull = 'cargo', children }: PlanShipProps) {
  const scale = size / lengthOf(hull)
  return (
    <g transform={`translate(${x} ${y}) rotate(${course})`}>
      <path d={planPath(hull)} transform={`scale(${scale * (hull === 'cargo' ? 1.5 : 1.15)} ${scale})`} fill={tone === 'own' ? 'var(--color-accent)' : 'var(--color-ship-other)'} stroke="var(--color-surface)" strokeWidth={1.6 / scale} strokeLinejoin="round" />
      {children}
    </g>
  )
}

/** A line that draws itself once. */
export function Line({ wait = 0, className, style, ...rest }: SVGProps<SVGPathElement> & { wait?: number }) {
  return <path pathLength={1} fill="none" stroke="var(--color-accent)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className={cn('pic-draw', className)} style={{ ...delay(wait), ...style }} {...rest} />
}

/** An arrowhead at a point, turned to a course. */
export function Head({ x, y, course, colour = 'var(--color-accent)', wait = 0 }: { x: number; y: number; course: number; colour?: string; wait?: number }) {
  return (
    <g className="pic-in" style={delay(wait)}>
      <path d="M-5 7 L0 0 L5 7" transform={`translate(${x} ${y}) rotate(${course})`} fill="none" stroke={colour} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  )
}

export function Words({ children, strong = false, night = false, className, ...rest }: SVGProps<SVGTextElement> & { strong?: boolean; night?: boolean }) {
  return (
    <text fontSize={13} className={cn(night ? 'fill-night-ink' : 'fill-text', strong && 'font-strong', className)} {...rest}>
      {children}
    </text>
  )
}
