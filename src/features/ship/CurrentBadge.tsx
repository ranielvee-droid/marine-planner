import { cn } from '@/design/cn'
import { Anchor, ICON_STROKE } from '@/design/icons'

export interface CurrentBadgeProps {
  /** The word, always shown ("Current"). */
  label: string
  /** Leading Anchor (default). Off where the row already leads with an Anchor. */
  icon?: boolean
  className?: string
}

/**
 * Marks the current ship / contract. "Current" is a selection fact, not a status: it takes the
 * accent-muted selection tone (DESIGN.md: teal marks the current selection) and never the green OK
 * placard, which is kept for certificate and item status. Same 24 dp shape as a small chip.
 *
 * TODO(design kit): `Badge` is count-only today; if more text badges appear, promote this to
 * `src/design/components` as a text variant of `Badge`.
 */
export function CurrentBadge({ label, icon = true, className }: CurrentBadgeProps) {
  return (
    <span
      data-testid="current-badge"
      className={cn('inline-flex min-h-6 shrink-0 items-center gap-1 rounded-chip bg-accent-muted px-2 py-0.5 text-caption font-strong text-accent-text', className)}
    >
      {icon ? <Anchor aria-hidden size={16} strokeWidth={ICON_STROKE} className="shrink-0" /> : null}
      <span className="whitespace-nowrap">{label}</span>
    </span>
  )
}
