import { Fragment, memo, useState, type CSSProperties, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useTranslation } from 'react-i18next'

import { Button, Card, CardHeader, CardTitle, IconButton, Numeral, StatusChip, Tag, TAG_ICONS } from '@/design/components'
import { cn } from '@/design/cn'
import { CalendarDays, Pencil, Ship } from '@/design/icons'
import { useMotionVariants, fade } from '@/design/motion'
import type { Settings } from '@/domain/settings'
import type { WatchSchedule } from '@/domain/types'
import { formatYmd, todayYmd } from '@/lib/dates'
import { WatchStrip } from '@/features/onboarding/WatchStrip'

import { activeBlockIndex, displayOffset, formatMinute, minuteOfDay, minutesToNextWatch, readClock, sortBlocks, splitMinutes } from '../dashboard'
import { useMinuteClock } from '../useClock'
import { ShipTimeSheet } from './ShipTimeSheet'

export interface TodayCardProps {
  time: Settings['time']
  schedule: WatchSchedule | null
  hasContract: boolean
  language: string
  onSetWatch: () => void
  /** Tablet grid: larger clocks. */
  large?: boolean
  /** Tablet grid: the 24-hour watch strip (with a now mark) along the bottom of the card. */
  showStrip?: boolean
  className?: string
  style?: CSSProperties
}

function ClockFace({
  label,
  value,
  period,
  meta,
  testId,
  large,
  action,
}: {
  label: string
  value: string
  period?: string
  meta?: string
  testId: string
  large?: boolean
  /** A 48 dp control beside the label (ship time: the Pencil). Pulled into the label line, so it adds no height. */
  action?: ReactNode
}) {
  return (
    <>
      <span className="flex min-h-5 items-center text-label font-strong text-text-muted">
        {label}
        {action ? <span className="-my-3.5 -ml-1">{action}</span> : null}
      </span>
      <Numeral data-testid={testId} size={large ? 'xl' : 'l'} value={value} maxChars={5} qualifier={period} className="mt-1" />
      {meta ? <span className="numerals mt-1 block text-label text-text-muted">{meta}</span> : null}
    </>
  )
}

/** "3 h 20 min": figures in the numeral face, units in the UI face beside them. */
function Duration({ minutes }: { minutes: number }) {
  const { t } = useTranslation('home')
  const parts = splitMinutes(minutes)
  const shown: { value: number; unit: string }[] = []
  if (parts.hours > 0) shown.push({ value: parts.hours, unit: t('today.unitH') })
  if (parts.minutes > 0 || parts.hours === 0) shown.push({ value: parts.minutes, unit: t('today.unitMin') })
  return (
    <span className="inline-flex items-baseline gap-x-1.5" data-testid="home-next-watch-in">
      {shown.map((part) => (
        <Fragment key={part.unit}>
          <Numeral value={part.value} />
          <span>{part.unit}</span>
        </Fragment>
      ))}
    </span>
  )
}

/**
 * Date, UTC and ship time, and today's watch blocks with the current (or next) one tagged.
 * Owns the live clock: it re-renders on each minute boundary, the rest of Home does not.
 */
export const TodayCard = memo(function TodayCard({ time, schedule, hasContract, language, onSetWatch, large, showStrip, className, style }: TodayCardProps) {
  const { t } = useTranslation('home')
  const now = useMinuteClock()
  const [sheetOpen, setSheetOpen] = useState(false)
  const chipVariants = useMotionVariants(fade)
  const offset = time.zoneOffsetMinutes
  const shipDate = todayYmd(offset, now)
  const blocks = schedule ? sortBlocks(schedule.blocks) : []
  const minute = minuteOfDay(now, offset)
  const active = activeBlockIndex(blocks, minute)
  const next = active === -1 ? minutesToNextWatch(blocks, minute) : null
  const utc = readClock(now, 0, time.use24h)
  const ship = readClock(now, offset, time.use24h)
  const offsetText = displayOffset(offset)

  return (
    <Card as="section" aria-labelledby="home-today-title" data-testid="home-today" style={style} className={cn('@container flex flex-col gap-4', className)}>
      <CardHeader trailing={<Numeral value={formatYmd(shipDate, language)} aria-label={`${t('today.date')} ${formatYmd(shipDate, language)}`} />}>
        <CardTitle id="home-today-title" as="h2">
          {t('today.title')}
        </CardTitle>
      </CardHeader>

      <div className="grid min-h-0 grid-cols-1 content-start gap-4 @min-[560px]:grid-cols-2 @min-[560px]:gap-6">
        <div className="grid grid-cols-2 content-start gap-4">
          <div className="min-w-0">
            <ClockFace testId="home-clock-utc" label={t('today.utc')} value={utc.time} period={utc.period} large={large} />
          </div>
          <div className="min-w-0">
            <ClockFace
              testId="home-clock-ship"
              label={t('today.shipTime')}
              value={ship.time}
              period={ship.period}
              meta={offsetText}
              large={large}
              action={
                <IconButton
                  icon={Pencil}
                  data-testid="home-ship-time"
                  aria-haspopup="dialog"
                  label={t('today.shipTimeChange', {
                    time: `${ship.time}${ship.period ? ` ${ship.period}` : ''}`,
                    offset: offsetText,
                  })}
                  onClick={() => setSheetOpen(true)}
                />
              }
            />
          </div>
        </div>

        <div className="min-h-0">
          {!schedule || schedule.pattern === 'none' || blocks.length === 0 ? (
            schedule?.pattern === 'none' ? (
              <p className="text-body text-text-muted">{t('today.dayWorker')}</p>
            ) : (
              <div className="flex flex-col items-start gap-1">
                <h3 className="text-body font-strong text-text">{t('today.noScheduleTitle')}</h3>
                <p className="text-body text-text-muted">{t('today.noScheduleBody')}</p>
                <Button variant="tonal" leadingIcon={hasContract ? CalendarDays : Ship} onClick={onSetWatch} className="mt-2">
                  {t('today.noScheduleAction')}
                </Button>
              </div>
            )
          ) : (
            <>
              <h3 className="text-label font-strong text-text-muted">{t('today.watches')}</h3>
              <ul className="mt-1 flex flex-col divide-y divide-divider" data-testid="home-watches">
                {blocks.map((block, index) => {
                  const isActive = index === active
                  const isNext = next?.index === index
                  return (
                    <li
                      key={`${block.startMin}-${block.endMin}`}
                      data-active={isActive || undefined}
                      data-next={isNext || undefined}
                      className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1"
                    >
                      <Numeral
                        size="m"
                        value={`${formatMinute(block.startMin)}–${formatMinute(block.endMin)}`}
                        aria-label={t('today.watchRange', {
                          start: formatMinute(block.startMin),
                          end: formatMinute(block.endMin),
                        })}
                      />
                      <AnimatePresence initial={false} mode="popLayout">
                        {isActive ? (
                          <motion.span key="on" variants={chipVariants} initial="initial" animate="animate" exit="exit">
                            <StatusChip kind="info" size="sm" label={t('today.onWatch')} />
                          </motion.span>
                        ) : isNext ? (
                          <motion.span key="next" variants={chipVariants} initial="initial" animate="animate" exit="exit">
                            <Tag icon={TAG_ICONS.next} size="sm" label={t('today.next')} />
                          </motion.span>
                        ) : null}
                      </AnimatePresence>
                    </li>
                  )
                })}
              </ul>
              {next ? (
                <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-label font-strong text-text-muted" data-testid="home-next-watch">
                  <span>{t('today.nextWatchLabel')}</span>
                  <Duration minutes={next.minutes} />
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>

      {showStrip && blocks.length > 0 ? <WatchStrip className="mt-auto pt-2" blocks={blocks} nowMinute={minute} /> : null}

      <ShipTimeSheet open={sheetOpen} onClose={() => setSheetOpen(false)} now={now} time={time} />
    </Card>
  )
})
