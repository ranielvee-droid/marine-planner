import type { HTMLAttributes } from 'react'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE } from '../icons'
import { STATUS_ICONS } from './statusIcons'
import { statusFg, type StatusTone } from './styles'

export interface StatusDotProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  kind: StatusTone
  /** Read by screen readers; shown visibly when `showLabel`. */
  label: string
  showLabel?: boolean
}

/**
 * The smallest status mark for dense places (table cells, calendar days). It is the status glyph,
 * not a coloured dot, so the shape still reads in greyscale and in Night; the word is in the DOM.
 */
export function StatusDot({ kind, label, showLabel = false, className, ...rest }: StatusDotProps) {
  const Icon = STATUS_ICONS[kind]
  return (
    <span data-status={kind} className={cn('inline-flex items-center gap-1.5', statusFg[kind], className)} {...rest}>
      <Icon aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
      <span className={showLabel ? 'text-label font-strong' : 'sr-only'}>{label}</span>
    </span>
  )
}
