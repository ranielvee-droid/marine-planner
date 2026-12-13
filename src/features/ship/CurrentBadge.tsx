import { cn } from '@/design/cn'
import { Anchor, ICON_SIZES, ICON_STROKE } from '@/design/icons'

export interface CurrentBadgeProps {
  /** The word, always shown ("Current", "On contract"). */
  label: string
  /** sm 24 (list rows, default) or md 32 (card header, beside the status chips). */
  size?: 'sm' | 'md'
  className?: string
  'data-testid'?: string
}

const SIZE = {
  sm: { box: 'min-h-6 gap-1 px-2 py-0.5 text-caption', icon: 16 },
  md: { box: 'min-h-8 gap-1.5 px-2.5 py-1 text-label', icon: ICON_SIZES.sm },
} as const

/**
 * Marks the current ship / contract: always the Anchor plus the word, one object on Ship, Me and
 * Home. "Current" is a fact, not a status and not a selection, so it is a plain outlined chip in
 * the neutral tier: green stays for OK, and teal stays for action, selection, focus and progress
 * (DESIGN.md section 1).
 */
export function CurrentBadge({ label, size = 'sm', className, 'data-testid': testId = 'current-badge' }: CurrentBadgeProps) {
  return (
    <span
      data-testid={testId}
      className={cn('inline-flex shrink-0 items-center rounded-chip border border-border-strong font-strong text-text', SIZE[size].box, className)}
    >
      <Anchor aria-hidden size={SIZE[size].icon} strokeWidth={ICON_STROKE} className="shrink-0" />
      <span className="whitespace-nowrap">{label}</span>
    </span>
  )
}
