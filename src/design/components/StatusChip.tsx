import { forwardRef, type HTMLAttributes } from 'react'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE, type LucideIcon } from '../icons'
import { STATUS_ICONS } from './statusIcons'
import { statusSolid, statusTint, type StatusTone } from './styles'

export type StatusKind = StatusTone

export interface StatusChipProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  kind: StatusKind
  /** The word, always shown: "OK", "Due in 12 d", "Overdue 3 d". Sentence case. */
  label: string
  /** Override the fixed icon (rarely: keep the vocabulary). */
  icon?: LucideIcon
  /** sm 24 (dense rows), md 32 chip (default), lg 48 dashboard tile. */
  size?: 'sm' | 'md' | 'lg'
  /** tint (default) or solid (emphasis slot: dashboard counts, the first overdue row). */
  tone?: 'tint' | 'solid'
}

/** Min heights (24 / 32 / 48): in a very narrow slot the word wraps to a second line, it is never cut. */
const SIZE: Record<NonNullable<StatusChipProps['size']>, string> = {
  sm: 'min-h-6 gap-1 px-2 py-0.5 text-caption',
  md: 'min-h-8 gap-1.5 px-2.5 py-1 text-label',
  lg: 'min-h-12 gap-2 px-4 py-2 text-body',
}

const ICON: Record<NonNullable<StatusChipProps['size']>, number> = { sm: 16, md: ICON_SIZES.sm, lg: ICON_SIZES.md }

/**
 * The status placard: icon + word + fill tier, always together (never colour alone).
 * Night encodes tiers by pattern: overdue solid, due 2 dp frame, OK hairline, info block.
 */
export const StatusChip = forwardRef<HTMLSpanElement, StatusChipProps>(function StatusChip(
  { kind, label, icon, size = 'md', tone = 'tint', className, ...rest },
  ref,
) {
  const Icon = icon ?? STATUS_ICONS[kind]
  return (
    <span
      ref={ref}
      data-status={kind}
      className={cn(
        'inline-flex max-w-full shrink-0 items-center rounded-chip border font-strong',
        SIZE[size],
        tone === 'solid' ? statusSolid[kind] : statusTint[kind],
        className,
      )}
      {...rest}
    >
      <Icon aria-hidden data-testid="status-icon" size={ICON[size]} strokeWidth={ICON_STROKE} className="shrink-0" />
      <span className="min-w-0 break-words">{label}</span>
    </span>
  )
})
