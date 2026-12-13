import type { CSSProperties } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useTranslation } from 'react-i18next'

import { Button, Card, CardHeader, CardTitle, EmptyState, Numeral, StatusChip } from '@/design/components'
import { cn } from '@/design/cn'
import { CalendarDays, Ship } from '@/design/icons'
import { useMotionVariants, fade } from '@/design/motion'
import type { Settings } from '@/domain/settings'
import type { WatchSchedule } from '@/domain/types'
import { formatYmd, formatZoneOffset, todayYmd } from '@/lib/dates'

import { activeBlockIndex, formatMinute, minuteOfDay, minutesToNextWatch, readClock, sortBlocks, splitMinutes } from '../dashboard'

export interface TodayCardProps {
  now: number
  time: Settings['time']
  schedule: WatchSchedule | null
  hasContract: boolean
  language: string
  onSetWatch: () => void
  /** Tablet grid: larger clocks. */
  large?: boolean
  className?: string
  style?: CSSProperties
}

function Clock({
  label,
  now,
  offset,
  use24h,
  meta,
  testId,
  large,
}: {
  label: string
  now: number
  offset: number
  use24h: boolean
  meta?: string
  testId: string
  large?: boolean
}) {
  const reading = readClock(now, offset, use24h)
  return (
    <div className="min-w-0">
      <p className="text-label font-strong text-text-muted">{label}</p>
      <Numeral data-testid={testId} size={large ? 'xl' : 'l'} value={reading.time} maxChars={5} qualifier={reading.period} className="mt-1" />
      {meta ? <p className="numerals mt-1 text-label text-text-muted">{meta}</p> : null}
    </div>
  )
}

/** Date, UTC and ship time (live), and today's watch blocks with the current one highlighted. */
export function TodayCard({ now, time, schedule, hasContract, language, onSetWatch, large, className, style }: TodayCardProps) {
  const { t } = useTranslation('home')
  const chipVariants = useMotionVariants(fade)
  const offset = time.zoneOffsetMinutes
  const shipDate = todayYmd(offset, now)
  const blocks = schedule ? sortBlocks(schedule.blocks) : []
  const minute = minuteOfDay(now, offset)
  const active = activeBlockIndex(blocks, minute)
  const next = active === -1 ? minutesToNextWatch(blocks, minute) : null
  const nextParts = next ? splitMinutes(next.minutes) : null

  return (
    <Card as="section" aria-labelledby="home-today-title" data-testid="home-today" style={style} className={cn('@container flex flex-col gap-4', className)}>
      <CardHeader trailing={<Numeral value={formatYmd(shipDate, language)} aria-label={`${t('today.date')} ${formatYmd(shipDate, language)}`} />}>
        <CardTitle id="home-today-title" as="h2">
          {t('today.title')}
        </CardTitle>
      </CardHeader>

      <div className="grid min-h-0 flex-1 grid-cols-1 content-start gap-4 @min-[560px]:grid-cols-2 @min-[560px]:gap-6">
        <div className="grid grid-cols-2 content-start gap-4">
          <Clock testId="home-clock-utc" label={t('today.utc')} now={now} offset={0} use24h={time.use24h} large={large} />
          <Clock
            testId="home-clock-ship"
            label={t('today.shipTime')}
            now={now}
            offset={offset}
            use24h={time.use24h}
            meta={formatZoneOffset(offset)}
            large={large}
          />
        </div>

        <div className="min-h-0">
          {!schedule || schedule.pattern === 'none' || blocks.length === 0 ? (
            schedule?.pattern === 'none' ? (
              <p className="text-body text-text-muted">{t('today.dayWorker')}</p>
            ) : (
              <EmptyState
                className="py-2"
                icon={CalendarDays}
                title={t('today.noScheduleTitle')}
                body={t('today.noScheduleBody')}
                action={
                  <Button variant="tonal" leadingIcon={hasContract ? CalendarDays : Ship} onClick={onSetWatch}>
                    {t('today.noScheduleAction')}
                  </Button>
                }
              />
            )
          ) : (
            <>
              <h3 className="text-label font-strong text-text-muted">{t('today.watches')}</h3>
              <ul className="mt-2 flex flex-wrap gap-2" data-testid="home-watches">
                {blocks.map((block, index) => {
                  const isActive = index === active
                  return (
                    <li
                      key={`${block.startMin}-${block.endMin}`}
                      data-active={isActive || undefined}
                      className={cn(
                        'inline-flex min-h-12 flex-wrap items-center gap-3 rounded-chip px-3 py-1',
                        isActive ? 'bg-selection night:ring-2 night:ring-inset night:ring-selection-edge' : 'bg-bg-sunken'
                      )}
                    >
                      <Numeral
                        size="m"
                        value={`${formatMinute(block.startMin)}\u2013${formatMinute(block.endMin)}`}
                        aria-label={t('today.watchRange', {
                          start: formatMinute(block.startMin),
                          end: formatMinute(block.endMin),
                        })}
                      />
                      <AnimatePresence initial={false}>
                        {isActive ? (
                          <motion.span key="on" variants={chipVariants} initial="initial" animate="animate" exit="exit">
                            <StatusChip kind="info" size="sm" label={t('today.onWatchNow')} />
                          </motion.span>
                        ) : null}
                      </AnimatePresence>
                    </li>
                  )
                })}
              </ul>
              {nextParts ? (
                <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5 text-label font-strong text-text-muted" data-testid="home-next-watch">
                  <span>{t('today.nextWatchLabel')}</span>
                  <Numeral
                    value={
                      nextParts.hours === 0
                        ? t('today.durationM', { minutes: nextParts.minutes })
                        : nextParts.minutes === 0
                          ? t('today.durationH', { hours: nextParts.hours })
                          : t('today.durationHm', { hours: nextParts.hours, minutes: nextParts.minutes })
                    }
                  />
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>
    </Card>
  )
}
