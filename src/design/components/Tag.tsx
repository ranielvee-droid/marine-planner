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
  sm: 'min-h-6 gap-1 px-2 py-0.5 text-caption',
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
 * for status, Tag for facts, FilterPill for filters). Spec: 1 dp `border` frame (never dashed), `bg-sunken`
 * fill, `text-muted` word at strong weight, 16 px icon. Night: hairline only, no fill (a lit block would
 * read as the Info placard).
 */
export const Tag = forwardRef<HTMLSpanElement, TagProps>(function Tag({ label, icon: Icon, size = 'md', className, ...rest }, ref) {
  return (
    <span
      ref={ref}
      data-tag=""
      className={cn(
        // Day: the sunken step under a white card is `bg` (text-muted 8.16:1 there; on `bg-sunken` it would
        // miss Day's 7:1 floor at 6.58). Dark: `bg-sunken`. Night: hairline, no fill.
        'inline-flex shrink-0 items-center rounded-chip border border-border bg-bg-sunken font-strong text-text-muted day:bg-bg night:bg-transparent',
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
