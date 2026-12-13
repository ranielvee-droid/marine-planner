import type { HTMLAttributes } from 'react'

import { cn } from '../cn'
import { RollingFigures } from './RollingFigures'

export interface BadgeProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** The count. Shown in the numeral face; 100+ shows "99+". */
  count: number
  /** Accessible text, e.g. "3 overdue". Required: a bare number means nothing to a screen reader. */
  label: string
  /** overdue (default; count badges exist for overdue only, per Night rule 6) or neutral. */
  kind?: 'overdue' | 'neutral'
  max?: number
}

/** Count badge: >= 20 dp, mono 12 / 700, solid with its bezel. */
export function Badge({ count, label, kind = 'overdue', max = 99, className, ...rest }: BadgeProps) {
  const text = count > max ? `${max}+` : String(count)
  return (
    <span
      role="img"
      aria-label={label}
      className={cn(
        'numerals inline-flex h-5 min-w-5 items-center justify-center rounded-pill border px-1.5 text-caption font-figure-display',
        kind === 'overdue'
          ? 'border-status-overdue-border bg-status-overdue-solid text-status-overdue-on-solid'
          : 'border-border-strong bg-surface-inverse text-text-inverse',
        className,
      )}
      {...rest}
    >
      {/* Rich tier: a changed count rolls digit by digit (the label already says the new number). */}
      <span aria-hidden>
        <RollingFigures text={text} />
      </span>
    </span>
  )
}
