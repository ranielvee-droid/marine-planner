import type { ReactNode } from 'react'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE, type LucideIcon } from '../icons'

export type StatTone = 'blue' | 'indigo' | 'teal' | 'ok' | 'due' | 'overdue' | 'plain'

export interface StatTileProps {
  icon: LucideIcon
  /** Short label under the glyph ("Overdue"). */
  label: string
  /** The big figure. */
  value: ReactNode
  /** Unit after the figure ("days"). */
  unit?: string
  /** One line under the figure (the first item, a date). */
  note?: ReactNode
  /** `due` and `overdue` only when something is due or overdue; `plain` is the white tile of a zero. */
  tone?: StatTone
  onSelect?: () => void
  className?: string
  'data-testid'?: string
}

const TONE: Record<StatTone, string> = {
  blue: 'bg-accent bg-(image:--gradient-stat-blue) text-on-hero',
  indigo: 'bg-accent bg-(image:--gradient-stat-indigo) text-on-hero',
  teal: 'bg-accent bg-(image:--gradient-stat-teal) text-on-hero',
  ok: 'bg-status-ok-solid bg-(image:--gradient-stat-ok) text-on-hero',
  due: 'bg-status-due-bg bg-(image:--gradient-stat-due) text-on-amber',
  overdue: 'bg-status-overdue-solid bg-(image:--gradient-stat-overdue) text-on-hero',
  plain: 'bg-surface text-text',
}

/** A vivid square-ish tile with one figure. The whole tile is the target when `onSelect` is set. */
export function StatTile({ icon: Icon, label, value, unit, note, tone = 'blue', onSelect, className, 'data-testid': testId }: StatTileProps) {
  const plain = tone === 'plain'
  const classes = cn(
    'flex min-h-36 min-w-0 flex-col rounded-card p-3.5 text-left shadow-(--shadow-soft-raised-1) medium:p-5',
    TONE[tone],
    onSelect && 'cursor-pointer transition-[filter,background-color] duration-(--duration-1) ease-out hover:shadow-(--shadow-soft-raised-2)',
    onSelect && (plain ? 'active:bg-state-pressed' : 'active:brightness-90'),
    className,
  )
  const body = (
    <>
      <Icon aria-hidden size={ICON_SIZES.lg} strokeWidth={ICON_STROKE} className={cn('shrink-0', plain && 'text-accent')} />
      <span className={cn('mt-2 block text-label font-strong', plain && 'text-text-muted')}>{label}</span>{' '}
      <span className="mt-auto flex flex-wrap items-baseline gap-x-1.5 pt-2">
        <span className="numerals-display text-numeral-l">{value}</span>{' '}
        {unit ? <span className={cn('text-label font-strong', plain && 'text-text-muted')}>{unit}</span> : null}
      </span>
      {note ? <span className={cn('mt-0.5 block min-w-0 text-label', plain && 'text-text-muted')}>{note}</span> : null}
    </>
  )
  return onSelect ? (
    <button type="button" data-press="sink" data-tone={tone} data-testid={testId} onClick={onSelect} className={classes}>
      {body}
    </button>
  ) : (
    <div data-tone={tone} data-testid={testId} className={classes}>
      {body}
    </div>
  )
}
