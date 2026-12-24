import { useTranslation } from 'react-i18next'

import { StatusChip } from '@/design/components'
import { cn } from '@/design/cn'
import type { DayShape, LightColour, StudyFigure } from '@/domain/study'

import { MASTERY_FILL } from './format'

export interface BarPart {
  id: string
  count: number
  fill: string
}

/** One whole split into its parts. The figures stand beside it in words. */
export function PartsBar({ parts, ...rest }: { parts: readonly BarPart[]; 'data-testid'?: string }) {
  if (parts.every((p) => p.count === 0)) return null
  return (
    <span aria-hidden className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-pill" {...rest}>
      {parts.map((p) => (p.count > 0 ? <span key={p.id} data-part={p.id} className={cn('min-w-1 rounded-[3px]', p.fill)} style={{ flexGrow: p.count, flexBasis: 0 }} /> : null))}
    </span>
  )
}

/** How much of a subject is known, still being learned, or not asked yet. */
export function MasteryBar(props: { known: number; learning: number; fresh: number }) {
  return <PartsBar data-testid="study-mastery" parts={(['known', 'learning', 'fresh'] as const).map((id) => ({ id, count: props[id], fill: MASTERY_FILL[id] }))} />
}

/** One entry of a chart legend: a swatch and its name in text colour. */
export function LegendItem({ fill, label }: { fill: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className={cn('size-3 shrink-0 rounded-[3px]', fill)} />
      <span className="text-label text-text-muted">{label}</span>
    </span>
  )
}

export function ResultChip({ right, size = 'md' }: { right: boolean; size?: 'sm' | 'md' }) {
  const { t } = useTranslation('study')
  return <StatusChip kind={right ? 'ok' : 'overdue'} size={size} label={t(right ? 'session.right' : 'session.wrong')} data-testid="study-result" data-state={right ? 'right' : 'wrong'} />
}

export function PassedChip({ passed, size = 'md' }: { passed: boolean; size?: 'sm' | 'md' }) {
  const { t } = useTranslation('study')
  return <StatusChip kind={passed ? 'ok' : 'overdue'} size={size} label={t(passed ? 'exam.passed' : 'exam.notPassed')} data-testid="exam-passed" data-state={passed ? 'passed' : 'not-passed'} />
}

const LIGHT: Record<LightColour, string> = { red: 'fill-light-red', white: 'fill-light-white', green: 'fill-light-green', yellow: 'fill-light-yellow' }

/** One day shape in a 24 × 24 box around (0, 0). */
function Shape({ shape }: { shape: DayShape }) {
  switch (shape) {
    case 'ball':
      return <circle r={11} />
    case 'diamond':
      return <path d="M0 -13 L11 0 L0 13 L-11 0 Z" />
    case 'cylinder':
      return <rect x={-9} y={-13} width={18} height={26} />
    case 'cone-up':
      return <path d="M0 -12 L12 11 L-12 11 Z" />
    case 'cone-down':
      return <path d="M0 12 L12 -11 L-12 -11 Z" />
  }
}

/**
 * The drawing of a question: lights against a night sky, or black shapes against a pale one. Its text alternative
 * says what is seen, not what it means, so it never gives the answer away.
 */
export function QuestionFigure({ figure, className }: { figure: StudyFigure; className?: string }) {
  const lights = figure.kind === 'lights'
  return (
    <div className={cn('flex h-48 w-full items-center justify-center rounded-inner', lights ? 'bg-night' : 'bg-accent-muted', className)} data-testid="study-figure">
      {lights ? (
        <svg role="img" aria-label={figure.alt} viewBox="-90 -90 180 180" className="h-full">
          {figure.lights.map(({ x, y, colour }) => (
            <g key={`${x} ${y}`} transform={`translate(${x * 25} ${(3 - y) * 25})`} className={LIGHT[colour]}>
              <circle r={14} opacity={0.22} />
              <circle r={7.5} />
            </g>
          ))}
        </svg>
      ) : (
        <svg role="img" aria-label={figure.alt} viewBox="-60 -60 120 120" className="h-full fill-text">
          {figure.shapes.map((shape, i) => (
            <g key={i} transform={`translate(0 ${(i - (figure.shapes.length - 1) / 2) * 32})`}>
              <Shape shape={shape} />
            </g>
          ))}
        </svg>
      )}
    </div>
  )
}
