import { useTranslation } from 'react-i18next'

import { cn } from '@/design/cn'
import type { WatchBlock } from '@/domain/types'

import { MINUTES_PER_DAY, formatMinuteOfDay } from './model'

const TICK_HOURS = [0, 4, 8, 12, 16, 20, 24] as const

const pct = (minutes: number): string => `${(minutes / MINUTES_PER_DAY) * 100}%`

/**
 * The day as one 24-hour bar in ship's time, with the watch blocks drawn on it (token fills only,
 * no chart library). Tick labels every 4 hours in the numeral face. One image for assistive tech,
 * named with the hours in words.
 */
export function WatchStrip({
  blocks,
  nowMinute,
  className,
}: {
  blocks: readonly WatchBlock[]
  /** Home: ship's time now, drawn as a 2 dp mark across the bar. */
  nowMinute?: number
  className?: string
}) {
  const { t } = useTranslation('onboarding')
  const ranges = blocks.map((b) => t('watch.range', { start: formatMinuteOfDay(b.startMin), end: formatMinuteOfDay(b.endMin) }))
  const summary = ranges.length === 0 ? t('watch.stripEmpty') : ranges.length === 2 ? t('watch.rangeAnd', { first: ranges[0], second: ranges[1] }) : ranges.join(', ')
  return (
    <figure className={cn('m-0 flex flex-col gap-2', className)} data-testid="watch-strip">
      <div role="img" aria-label={`${t('watch.stripLabel')}: ${summary}`} className="relative h-12 overflow-hidden rounded-field border-2 border-border-strong bg-bg-sunken">
        {TICK_HOURS.slice(1, -1).map((hour) => (
          <span key={hour} aria-hidden className="absolute inset-y-0 w-px bg-divider" style={{ left: pct(hour * 60) }} />
        ))}
        {blocks.map((block, index) => (
          <span
            key={index}
            data-testid="watch-block"
            aria-hidden
            className="absolute inset-y-1 flex items-center justify-center overflow-hidden rounded-skeleton border-2 border-accent bg-accent-muted"
            style={{ left: pct(block.startMin), width: pct(block.endMin - block.startMin) }}
          />
        ))}
        {nowMinute !== undefined ? (
          <span data-testid="watch-strip-now" aria-hidden className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-text" style={{ left: pct(nowMinute) }} />
        ) : null}
      </div>
      <div aria-hidden className="relative h-5">
        {TICK_HOURS.map((hour) => (
          <span
            key={hour}
            className={cn(
              'numerals absolute top-0 text-label text-text-muted',
              hour === 0 ? 'translate-x-0' : hour === 24 ? '-translate-x-full' : '-translate-x-1/2',
            )}
            style={{ left: pct(hour * 60) }}
          >
            {String(hour).padStart(2, '0')}
          </span>
        ))}
      </div>
      <figcaption className="text-label text-text-muted">{t('watch.shipTime')}</figcaption>
    </figure>
  )
}
