import { forwardRef, type HTMLAttributes } from 'react'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE, type LucideIcon } from '../icons'

export interface TagProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** The word, always shown ("In renewal", "Submitted to agency", "Current"). */
  label: string
  /** Required: a tag is icon + word, like the placard, so it never depends on its frame alone. */
  icon: LucideIcon
  /** sm 24 (dense rows, beside a sm StatusChip) or md 32 (beside a md StatusChip). */
  size?: 'sm' | 'md'
}

const SIZE = {
  sm: { box: 'min-h-6 gap-1 px-2 py-0.5 text-caption', icon: 16 },
  md: { box: 'min-h-8 gap-1.5 px-2.5 py-1 text-label', icon: ICON_SIZES.sm },
} as const

/**
 * Neutral workflow tag: a fact about a record ("In renewal", "Submitted to agency"), not its health.
 * It sits beside the status placard and must never read as one: no fill, no status hue, a dashed
 * `border-strong` outline (a pattern no placard uses, so it stays distinct in Night too), `text-muted`
 * word and its own icon. Same heights as StatusChip so the two line up in a row.
 */
export const Tag = forwardRef<HTMLSpanElement, TagProps>(function Tag({ label, icon: Icon, size = 'md', className, ...rest }, ref) {
  return (
    <span
      ref={ref}
      data-tag=""
      className={cn('inline-flex shrink-0 items-center rounded-chip border border-dashed border-border-strong bg-transparent font-strong text-text-muted', SIZE[size].box, className)}
      {...rest}
    >
      <Icon aria-hidden size={SIZE[size].icon} strokeWidth={ICON_STROKE} className="shrink-0" />
      <span className="whitespace-nowrap">{label}</span>
    </span>
  )
})
