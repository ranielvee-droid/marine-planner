import { Tag, TAG_ICONS } from '@/design/components'

export interface CurrentBadgeProps {
  /** The word, always shown ("Current", "On contract"). */
  label: string
  /** sm 24 (list rows, default) or md 32 (card header, beside the status chips). */
  size?: 'sm' | 'md'
  className?: string
  'data-testid'?: string
}

/**
 * @deprecated Use the kit `Tag` with `TAG_ICONS.current` (DESIGN.md: three chip shapes only). Kept as a
 * thin wrapper so the Me screens that still import it render the same Tag; Ship and Home use Tag directly.
 */
export function CurrentBadge({ label, size = 'sm', className, 'data-testid': testId = 'current-badge' }: CurrentBadgeProps) {
  return <Tag icon={TAG_ICONS.current} label={label} size={size} className={className} data-testid={testId} />
}
