import { useTranslation } from 'react-i18next'

import { useSettings } from '@/app/providers'
import { Readout, StatusChip } from '@/design/components'
import { cn } from '@/design/cn'

import { ClockReadout, Duration } from './cards/TodayCard'
import { activeBlockIndex, displayOffset, formatMinute, minuteOfDay, minutesToNextWatch, readClock, sortBlocks } from './dashboard'
import { useMinuteClock } from './useClock'
import { useDashboardData } from './useDashboardData'

/**
 * The live readout strip for tablet hubs (Planner): UTC, ship time and the next watch, read from the
 * same settings, schedule and minute clock as Home's Today card. Flat on the panel (three Readouts,
 * labels under the ledger), with a hairline under it; nothing here is pressable. The ship clock is
 * changed on Home or in Settings, Time.
 */
export function ClockStrip({ className }: { className?: string }) {
  const { t } = useTranslation('home')
  const { settings } = useSettings()
  const time = settings.time
  const now = useMinuteClock()
  const { result } = useDashboardData()
  const schedule = result.state === 'ready' ? result.data.schedule : null
  const blocks = schedule && schedule.pattern !== 'none' ? sortBlocks(schedule.blocks) : []
  const minute = minuteOfDay(now, time.zoneOffsetMinutes)
  const active = activeBlockIndex(blocks, minute)
  const next = active === -1 ? minutesToNextWatch(blocks, minute) : null
  const utc = readClock(now, 0, time.use24h)
  const ship = readClock(now, time.zoneOffsetMinutes, time.use24h)
  const activeBlock = active >= 0 ? blocks[active] : undefined
  const nextBlock = next ? blocks[next.index] : undefined
  const minutesToEnd = activeBlock ? (activeBlock.endMin - minute + 1440) % 1440 : 0

  return (
    <section aria-label={t('strip.label')} data-testid="clock-strip" className={cn('grid grid-cols-3 gap-6 border-b border-divider pb-4', className)}>
      <ClockReadout testId="strip-clock-utc" label={t('today.utc')} value={utc.time} period={utc.period} meta={t('today.utcZone')} />
      <ClockReadout testId="strip-clock-ship" label={t('today.shipTime')} value={ship.time} period={ship.period} meta={<span className="numerals">{displayOffset(time.zoneOffsetMinutes)}</span>} />
      {activeBlock ? (
        <Readout
          data-testid="strip-watch"
          size="l"
          value={formatMinute(activeBlock.endMin)}
          label={t('today.watchEnds')}
          status={<StatusChip kind="info" size="sm" label={t('today.onWatch')} />}
          meta={
            <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
              <span>{t('today.endsIn')}</span>
              <Duration minutes={minutesToEnd} testId="strip-watch-in" />
            </span>
          }
        />
      ) : nextBlock && next ? (
        <Readout
          data-testid="strip-watch"
          size="l"
          value={formatMinute(nextBlock.startMin)}
          label={t('today.nextWatch')}
          meta={
            <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
              <span>{t('today.startsIn')}</span>
              <Duration minutes={next.minutes} testId="strip-watch-in" />
            </span>
          }
        />
      ) : (
        <Readout data-testid="strip-watch" size="l" value="—" label={t('today.nextWatch')} meta={schedule?.pattern === 'none' ? t('today.dayWorkShort') : t('today.noScheduleShort')} />
      )}
    </section>
  )
}
