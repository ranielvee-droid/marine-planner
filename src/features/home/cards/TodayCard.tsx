import { Fragment, memo, useState, type CSSProperties, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Button, Card, CardHeader, CardTitle, IconButton, Numeral, Readout, StatusChip } from '@/design/components'
import { cn } from '@/design/cn'
import { CalendarDays, ChevronRight, ICON_SIZES, ICON_STROKE, Pencil, Ship } from '@/design/icons'
import { useMotionVariants, fade } from '@/design/motion'
import { formatTimeOfDay, jobsDueOn } from '@/domain/jobOrders'
import type { Settings } from '@/domain/settings'
import type { JobOrder, WatchSchedule } from '@/domain/types'
import { JobHealthChip, JobStatusTag } from '@/features/planner/parts'
import { formatYmd, todayYmd } from '@/lib/dates'
import { WatchStrip } from '@/features/onboarding/WatchStrip'

import { activeBlockIndex, displayOffset, formatMinute, minuteOfDay, minutesToNextWatch, readClock, sortBlocks, splitMinutes } from '../dashboard'
import { useMinuteClock } from '../useClock'
import { ShipTimeSheet } from './ShipTimeSheet'

export interface TodayCardProps {
  time: Settings['time']
  schedule: WatchSchedule | null
  /** Job orders in the Planner's scope; the ones due on today's ship date are listed. */
  jobs?: readonly JobOrder[]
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

/**
 * A clock as a Readout (DESIGN.md §11): the time on the value line, the ledger, then what it is ("UTC",
 * "Ship time") under it like an instrument's legend, never as an eyebrow above the figure. The ship-time
 * Pencil sits at the end of the label line (a 48 dp target pulled into the line, so it adds no height).
 */
export function ClockReadout({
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
  /** One meta line: the zone ("Zone Z"), or the offset (pass figures inside a `numerals` span). */
  meta?: ReactNode
  testId: string
  large?: boolean
  action?: ReactNode
}) {
  return (
    <Readout
      data-testid={testId}
      value={value}
      qualifier={period}
      maxChars={5}
      size={large ? 'xl' : 'l'}
      label={label}
      status={action ? <span className="-my-3.5 -mr-3">{action}</span> : undefined}
      meta={meta}
    />
  )
}

/** "3 h 20 min": figures in the numeral face, units in the UI face beside them. */
export function Duration({ minutes, testId = 'home-next-watch-in' }: { minutes: number; testId?: string }) {
  const { t } = useTranslation('home')
  const parts = splitMinutes(minutes)
  const shown: { value: number; unit: string }[] = []
  if (parts.hours > 0) shown.push({ value: parts.hours, unit: t('today.unitH') })
  if (parts.minutes > 0 || parts.hours === 0) shown.push({ value: parts.minutes, unit: t('today.unitMin') })
  return (
    <span className="inline-flex items-baseline gap-x-1.5" data-testid={testId}>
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
export const TodayCard = memo(function TodayCard({ time, schedule, jobs, hasContract, language, onSetWatch, large, showStrip, className, style }: TodayCardProps) {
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
            {/* The zone letter as the meta line, so both clocks have the same lines and their ledgers align. */}
            <ClockReadout testId="home-clock-utc" label={t('today.utc')} value={utc.time} period={utc.period} meta={t('today.utcZone')} large={large} />
          </div>
          <div className="min-w-0">
            <ClockReadout
              testId="home-clock-ship"
              label={t('today.shipTime')}
              value={ship.time}
              period={ship.period}
              meta={<span className="numerals">{offsetText}</span>}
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
                          // The word alone: the kit's Next tag glyph is an arrow, which reads as an action
                          // here (craft rule D1), and Clock is reserved for "Due".
                          <motion.span key="next" variants={chipVariants} initial="initial" animate="animate" exit="exit" data-next-word="" className="px-2 text-label font-strong text-text-muted">
                            {t('today.next')}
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

      <TodayJobs jobs={jobs ?? NO_JOBS} shipDate={shipDate} now={now} offset={offset} />

      {showStrip && blocks.length > 0 ? <WatchStrip className="mt-auto pt-2" blocks={blocks} nowMinute={minute} /> : null}

      <ShipTimeSheet open={sheetOpen} onClose={() => setSheetOpen(false)} now={now} time={time} />
    </Card>
  )
})

const NO_JOBS: readonly JobOrder[] = []

/**
 * Today's job orders on the ship's date, due time first (whole-day jobs last), each opening its job in the
 * Planner. A job whose time has passed carries the Overdue placard (icon and word); one in progress its Tag;
 * a done one stays, struck through and muted, with the Done placard.
 */
function TodayJobs({ jobs, shipDate, now, offset }: { jobs: readonly JobOrder[]; shipDate: string; now: number; offset: number }) {
  const { t } = useTranslation('home')
  const today = jobsDueOn(jobs, shipDate, now, offset)
  return (
    <div role="group" aria-labelledby="home-jobs-title" className="flex flex-col gap-1 border-t border-divider pt-3" data-testid="home-jobs">
      <h3 id="home-jobs-title" className="text-label font-strong text-text-muted">
        {t('today.jobsTitle')}
      </h3>
      {today.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <p className="text-body text-text-muted" data-testid="home-jobs-none">
            {t('today.jobsNone')}
          </p>
          <Link
            to="/planner"
            className="-mr-3 inline-flex min-h-12 items-center gap-2 rounded-button px-3 font-strong text-accent-text transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed"
            data-testid="home-open-planner"
          >
            <CalendarDays aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0" />
            {t('today.openPlanner')}
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-divider" data-testid="home-jobs-list">
          {today.map(({ job, minutes, health }) => (
            <li key={job.id} className="@container" data-testid="home-job" data-health={health} data-job-id={job.id}>
              <Link
                to={`/planner/jobs/${encodeURIComponent(job.id)}`}
                className="group/row -mx-2 flex min-h-12 items-center gap-3 rounded-button px-2 text-left transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed"
              >
                <span className="w-14 shrink-0 self-start pt-2.5">
                  {minutes === null ? <span className="text-label font-strong text-text-muted">{t('today.anyTime')}</span> : <Numeral value={formatTimeOfDay(minutes)} />}
                </span>
                <span className="flex min-w-0 flex-1 flex-col items-start gap-1 py-2 @min-[24rem]:flex-row @min-[24rem]:items-center @min-[24rem]:justify-between @min-[24rem]:gap-3">
                  <span className={cn('min-w-0 text-body', health === 'done' ? 'text-text-muted line-through decoration-1' : 'text-text')}>{job.title}</span>
                  <span className="flex shrink-0 flex-wrap items-center gap-2 empty:hidden">
                    <JobHealthChip job={job} nowMs={now} />
                    <JobStatusTag status={job.status} />
                  </span>
                </span>
                <ChevronRight aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-text-faint group-active/row:text-text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
