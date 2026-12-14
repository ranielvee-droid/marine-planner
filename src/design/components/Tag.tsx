import { forwardRef, type HTMLAttributes } from 'react'

import { cn } from '../cn'
import { Anchor, ArrowRight, CircleDashed, ICON_STROKE, type LucideIcon } from '../icons'

export interface TagProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** The word, always shown ("Current", "Next", "In renewal", "Submitted to agency"). */
  label: string
  /** Required: a tag is icon + word, like the placard, so it never depends on its frame alone. */
  icon: LucideIcon
  /** sm 24 (rows, beside a sm StatusChip) or md 32 (card headers, beside a md StatusChip). */
  size?: 'sm' | 'md'
}

/** Same heights and paddings as StatusChip so a tag and a placard line up in one row. Icon 16 at both sizes. */
const SIZE = {
  sm: 'min-h-6 gap-1 px-2 py-0.5 text-label',
  md: 'min-h-8 gap-1.5 px-2.5 py-1 text-label',
} as const

const TAG_ICON = 16

/**
 * The fixed icons for the neutral facts the app shows as tags (one vocabulary, like the status icons).
 * Workflow flags on certificates use WORKFLOW_TAG_ICONS (In renewal RotateCw, Submitted Send).
 */
export const TAG_ICONS = {
  /** "Current" contract, ship or assignment. */
  current: Anchor,
  /** "Next" (the upcoming one). */
  next: ArrowRight,
  /** "Coming" / planned, not started. */
  coming: CircleDashed,
} as const satisfies Record<string, LucideIcon>

/**
 * Neutral tag: a fact about a record ("Current", "Next", "Coming", "In renewal", "Submitted to agency"),
 * not its health, so it must never read as a status placard. One of the three chip shapes (StatusChip
 * for status, Tag for facts, FilterPill for filters). Spec: flat, a 1 dp `border-strong` frame (never dashed),
 * no fill, `text-muted` word at strong weight, 16 px icon. Night: a `border` hairline, no fill (a lit block
 * would read as the Info placard).
 */
export const Tag = forwardRef<HTMLSpanElement, TagProps>(function Tag({ label, icon: Icon, size = 'md', className, ...rest }, ref) {
  return (
    <span
      ref={ref}
      data-tag=""
      className={cn(
        // Flat (soft-surface.md §6): no fill, no shadow, a 1 dp `border-strong` hairline so the tag holds its
        // shape on every surface; the word reads on whatever it sits on (text-muted >= 7.87 Day, 9.10 Dark).
        // Night: the quieter `border` hairline (a lit frame would compete with the status placards).
        'inline-flex shrink-0 items-center rounded-chip border border-border-strong bg-transparent font-strong text-text-muted night:border-border',
        SIZE[size],
        className,
      )}
      {...rest}
    >
      <Icon aria-hidden size={TAG_ICON} strokeWidth={ICON_STROKE} className="shrink-0" />
      <span className="whitespace-nowrap">{label}</span>
    </span>
  )
})
