import { cn } from '@/design/cn'
import { DAY_MIN, type WorkBlock } from '@/domain/restHours'

export interface RestBarProps {
  /** null: nothing is recorded. */
  work: readonly WorkBlock[] | null
  length?: number
  /** Not the record yet: the watches to come. */
  planned?: boolean
  className?: string
}

/**
 * One ship's day as a thin 24-hour bar, work drawn on it. Decorative: the row says the hours in words. A day
 * with nothing recorded is an open outline, never a day of rest.
 */
export function RestBar({ work, length = DAY_MIN, planned = false, className }: RestBarProps) {
  const pct = (m: number): string => `${(m / length) * 100}%`
  return (
    <span aria-hidden data-testid="rest-bar" className={cn('relative block h-2.5 overflow-hidden rounded-pill', work ? 'bg-progress-track' : 'border border-dashed border-edge', className)}>
      {work?.map((b) => (
        <span key={b.startMin} className={cn('absolute inset-y-0', planned ? 'bg-outline' : 'bg-accent')} style={{ left: pct(b.startMin), width: pct(b.endMin - b.startMin) }} />
      ))}
    </span>
  )
}
