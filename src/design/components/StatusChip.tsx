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

const SIZE: Record<NonNullable<StatusChipProps['size']>, string> = {
  sm: 'h-6 gap-1 px-2 text-caption',
  md: 'h-8 gap-1.5 px-2.5 text-label',
  lg: 'h-12 gap-2 px-4 text-body',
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
        'inline-flex max-w-full shrink-0 items-center rounded-chip border font-strong whitespace-nowrap',
        SIZE[size],
        tone === 'solid' ? statusSolid[kind] : statusTint[kind],
        className,
      )}
      {...rest}
    >
      <Icon aria-hidden data-testid="status-icon" size={ICON[size]} strokeWidth={ICON_STROKE} className="shrink-0" />
      <span className="truncate">{label}</span>
    </span>
  )
})
