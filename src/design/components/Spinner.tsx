import type { HTMLAttributes } from 'react'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE, LoaderCircle } from '../icons'

export interface SpinnerProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** Always required: what is happening ("Loading…", "Writing backup…"). */
  label: string
  /** Show the label next to the glyph (default) or only to screen readers. */
  showLabel?: boolean
  size?: 'sm' | 'md'
}

/** Busy glyph with its words. For actions and small regions; content loading uses Skeleton, never a centred spinner. */
export function Spinner({ label, showLabel = true, size = 'md', className, ...rest }: SpinnerProps) {
  return (
    <span role="status" className={cn('inline-flex items-center gap-2 text-text-muted', className)} {...rest}>
      <LoaderCircle aria-hidden size={size === 'sm' ? ICON_SIZES.sm : ICON_SIZES.md} strokeWidth={ICON_STROKE} className="spin-busy shrink-0 text-accent-text" />
      <span className={showLabel ? 'text-label font-strong' : 'sr-only'}>{label}</span>
    </span>
  )
}
