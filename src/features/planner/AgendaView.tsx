import { Fragment, type ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'

import { Button, EmptyState, FilterPill, Figures, ListGroup, StatusChip, Tag } from '@/design/components'
import { cn } from '@/design/cn'
import { formatYmdDisplay, longMonthNames, NBSP } from '@/design/dates'
import { CalendarDays, ChevronRight, ClipboardList, ICON_SIZES, ICON_STROKE, Pencil, Plus, RotateCw, ShipWheel, TriangleAlert, type LucideIcon } from '@/design/icons'
import { formatMinute } from '@/features/home/dashboard'
import { type Agenda, type AgendaDay, type AgendaJob, type AgendaWatch, formatTimeOfDay, localParts } from '@/domain/jobOrders'
import type { WatchBlock, Ymd } from '@/domain/types'
import { parseYmd } from '@/domain/ymd'

import type { PlannerView } from './model'
import { JobHealthChip, JobStatusTag, PriorityTag } from './parts'

export interface AgendaViewProps {
  view: PlannerView
  agenda: Agenda
  /** The schedule's blocks (for the Week view's one-line summary), sorted. */
  blocks: readonly WatchBlock[]
  /** 'none' = day work; null = no schedule yet. */
  schedulePattern: string | null
  nowMs: number
  offsetMinutes: number
  selectedId: string | null
  /** Done jobs in the shown range (for the Show done pill's count). */
  doneCount: number
  showDone: boolean
  onShowDone: (show: boolean) => void
  onOpen: (id: string) => void
  /** Phone: rows carry a chevron (they open a screen). */
  chevrons: boolean
  /** No job order at all yet: the empty state with its CTA. */
  empty: boolean
  onAdd: () => void
  /** Where the watch schedule is changed (the Ship tab); null hides the link. */
  onChangeWatches: (() => void) | null
  /** Tablets, where the agenda scrolls in its own panel: the Week view's day headings stay in sight. */
  stickyHeadings?: boolean
  className?: string
}

/** "Mon" for a date, in the UI locale. */
function shortWeekday(day: Ymd, language: string): string {
  const p = parseYmd(day)
  if (!p) return ''
  const date = new Date(Date.UTC(p.year, p.month - 1, p.day))
  try {
    return new Intl.DateTimeFormat(language, { weekday: 'short', timeZone: 'UTC' }).format(date).replace(/\.$/, '')
  } catch {
    return new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(date)
  }
}

/** "Monday 14 December 2026". */
function longDate(day: Ymd, language: string): string {
  const p = parseYmd(day)
  if (!p) return day
  const date = new Date(Date.UTC(p.year, p.month - 1, p.day))
  const weekday = ((): string => {
    try {
      return new Intl.DateTimeFormat(language, { weekday: 'long', timeZone: 'UTC' }).format(date)
    } catch {
      return new Intl.DateTimeFormat('en', { weekday: 'long', timeZone: 'UTC' }).format(date)
    }
  })()
  return `${weekday} ${p.day} ${longMonthNames(language)[p.month - 1] ?? ''} ${p.year}`
}

/**
 * The agenda: overdue job orders pinned on top (the brightest thing on the screen), then in-progress work
 * that is due on another day (kept in sight), then the shown day or week in time order: watches as time
 * blocks (read-only, from the watch schedule) and job orders at their due time. Done jobs stay, struck
 * through and muted, until "Show done" is turned off. Each list is one raised container (never a card per row).
 */
export function AgendaView(props: AgendaViewProps) {
  const { view, agenda, blocks, schedulePattern, nowMs, offsetMinutes, selectedId, doneCount, showDone, onShowDone, onOpen, chevrons, empty, onAdd, onChangeWatches, stickyHeadings = false, className } = props
  const { t, i18n } = useTranslation('planner')
  const language = i18n.language
  const first = agenda.days[0]?.day
  const title = view === 'week' && first ? t('agenda.weekOf', { date: formatYmdDisplay(first, language) }) : first ? longDate(first, language) : ''

  const row = (entry: AgendaJob, context: 'pinned' | 'day') => (
    <JobRow key={entry.job.id} entry={entry} context={context} nowMs={nowMs} offsetMinutes={offsetMinutes} selected={entry.job.id === selectedId} chevron={chevrons} onOpen={onOpen} />
  )

  return (
    <section aria-labelledby="planner-agenda-title" data-testid="planner-agenda" data-view={view} className={cn('flex flex-col gap-5', className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id="planner-agenda-title" className="min-w-0 text-title font-strong text-text" data-testid="planner-agenda-title">
          {title}
        </h2>
        {empty ? null : (
          <FilterPill
            label={t('agenda.showDone')}
            selected={showDone}
            aria-pressed={showDone}
            count={doneCount}
            onClick={() => onShowDone(!showDone)}
            data-testid="planner-show-done"
          />
        )}
      </div>

      {empty ? (
        <EmptyState
          data-testid="planner-empty"
          icon={ClipboardList}
          title={t('empty.title')}
          body={t('empty.body')}
          action={
            <Button variant="primary" leadingIcon={Plus} onClick={onAdd} data-testid="planner-add-first">
              {t('empty.action')}
            </Button>
          }
        />
      ) : null}

      {agenda.overdue.length > 0 ? (
        <Group id="overdue" icon={TriangleAlert} title={t('agenda.overdue')} count={agenda.overdue.length} strong>
          {agenda.overdue.map((entry) => row(entry, 'pinned'))}
        </Group>
      ) : null}

      {agenda.inProgress.length > 0 ? (
        <Group id="in-progress" icon={RotateCw} title={t('agenda.inProgress')} count={agenda.inProgress.length}>
          {agenda.inProgress.map((entry) => row(entry, 'pinned'))}
        </Group>
      ) : null}

      {view === 'week' ? <WeekWatches blocks={blocks} pattern={schedulePattern} /> : null}

      {view === 'week' ? (
        <WeekList days={agenda.days} language={language} label={title} empty={empty} stickyHeadings={stickyHeadings}>
          {(day) => day.entries.map((entry) => (entry.kind === 'watch' ? null : row(entry, 'day')))}
        </WeekList>
      ) : (
        agenda.days.map((day) => (
          <DaySection key={day.day} day={day} pattern={schedulePattern} empty={empty}>
            {day.entries.map((entry) => (entry.kind === 'watch' ? <WatchRow key={`w-${entry.startMin}`} watch={entry} /> : row(entry, 'day')))}
          </DaySection>
        ))
      )}

      <WatchSource pattern={schedulePattern} onChange={onChangeWatches} />
    </section>
  )
}

function Group({ id, icon: Icon, title, count, strong = false, children }: { id: string; icon: LucideIcon; title: string; count: number; strong?: boolean; children: ReactNode }) {
  const headingId = `planner-group-${id}`
  return (
    <section aria-labelledby={headingId} data-testid={`planner-group-${id}`}>
      <h3 id={headingId} className={cn('mb-2 flex items-center gap-2 text-label font-strong', strong ? 'text-text' : 'text-text-muted')}>
        <Icon aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className={cn('shrink-0', strong && 'text-status-overdue-fg')} />
        <span>{title}</span>
        <span className="numerals font-figure">{count}</span>
      </h3>
      <ListGroup inset={false} aria-labelledby={headingId}>
        {children}
      </ListGroup>
    </section>
  )
}

/** Day and Month views: the one shown day, its watches and job orders in one raised list. */
function DaySection({ day, pattern, empty, children }: { day: AgendaDay; pattern: string | null; empty: boolean; children: ReactNode }) {
  const { t } = useTranslation('planner')
  const headingId = `planner-day-${day.day}`
  const hasRows = day.jobs.length > 0 || day.watches.length > 0
  return (
    <section aria-labelledby={headingId} data-testid="planner-day-section" data-day={day.day} data-today={day.isToday || undefined}>
      <h3 id={headingId} className="mb-2 flex items-center gap-2 text-label font-strong text-text-muted">
        <span>{t('agenda.dayHeading')}</span>
        {day.isToday ? <Tag size="sm" icon={CalendarDays} label={t('calendar.today')} data-testid="planner-today-mark" /> : null}
      </h3>
      {hasRows ? (
        <ListGroup inset={false} aria-labelledby={headingId}>
          {children}
        </ListGroup>
      ) : null}
      {day.jobs.length === 0 && !empty ? (
        <p className={cn('text-body text-text-muted', hasRows && 'mt-2')} data-testid="planner-day-free">
          {pattern === 'none' || day.watches.length === 0 ? t('agenda.freeDay') : t('agenda.freeDayWatches')}
        </p>
      ) : null}
    </section>
  )
}

/**
 * Week view: the whole week in one raised list (common region, soft-surface §5), each day a flat heading
 * band inside it, never a card per day. A day with nothing due says so on its heading line. On tablets,
 * where the agenda scrolls in its own panel, the day heading stays at the top while its rows pass under it.
 */
function WeekList({
  days,
  language,
  label,
  empty,
  stickyHeadings,
  children,
}: {
  days: readonly AgendaDay[]
  language: string
  label: string
  empty: boolean
  stickyHeadings: boolean
  children: (day: AgendaDay) => ReactNode
}) {
  const { t } = useTranslation('planner')
  return (
    // overflow-clip (not hidden): the rounded corners still clip, and the sticky headings keep working.
    <ListGroup inset={false} label={label} className="overflow-clip!" data-testid="planner-week-list">
      {days.map((day) => {
        const headingId = `planner-day-${day.day}`
        const free = day.jobs.length === 0 && !empty
        return (
          <li key={day.day} className="list-none" aria-labelledby={headingId} data-testid="planner-day-section" data-day={day.day} data-today={day.isToday || undefined}>
            <div
              className={cn(
                'flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 bg-surface-inset px-4 py-2',
                day.jobs.length > 0 && 'border-b border-divider',
                stickyHeadings && 'sticky top-0 z-1',
              )}
            >
              <h3 id={headingId} className="flex items-center gap-2 text-label font-strong text-text">
                <span className="whitespace-nowrap">{dayHeading(day.day, language)}</span>
                {day.isToday ? <Tag size="sm" icon={CalendarDays} label={t('calendar.today')} data-testid="planner-today-mark" /> : null}
              </h3>
              {free ? (
                <p className="text-label text-text-muted" data-testid="planner-day-free">
                  {t('agenda.freeShort')}
                </p>
              ) : null}
            </div>
            {day.jobs.length > 0 ? (
              <ListGroup variant="plain" inset={false} aria-labelledby={headingId}>
                {children(day)}
              </ListGroup>
            ) : null}
          </li>
        )
      })}
    </ListGroup>
  )
}

/** "Mon 14 Dec 2026": a heading in the UI face (its figures are already tabular), never split into two faces. */
function dayHeading(day: Ymd, language: string): string {
  return `${shortWeekday(day, language)}${NBSP}${formatYmdDisplay(day, language)}`
}

/**
 * The time column: the due time in mono, or "Any time" for a job due by the end of the day. One width for
 * every row (4.5 rem, so it grows with the font scale) that holds "Any time" on one line: titles stay aligned.
 */
function TimeCell({ minutes, muted }: { minutes: number | null; muted?: boolean }) {
  const { t } = useTranslation('planner')
  return (
    <span className={cn('w-18 shrink-0 pt-0.5 whitespace-nowrap', muted ? 'text-text-muted' : 'text-text')}>
      {minutes === null ? <span className="text-label font-strong">{t('agenda.anyTime')}</span> : <span className="numerals text-body font-figure">{formatTimeOfDay(minutes)}</span>}
    </span>
  )
}

function JobRow({
  entry,
  context,
  nowMs,
  offsetMinutes,
  selected,
  chevron,
  onOpen,
}: {
  entry: AgendaJob
  context: 'pinned' | 'day'
  nowMs: number
  offsetMinutes: number
  selected: boolean
  chevron: boolean
  onOpen: (id: string) => void
}) {
  const { t, i18n } = useTranslation('planner')
  const { job } = entry
  const done = job.status === 'done'
  // Pinned rows are on another day: they say when (date and time); day rows only need the time.
  const due = localParts(job.due, offsetMinutes)
  const when =
    context === 'pinned'
      ? due.minutes === null
        ? formatYmdDisplay(due.date, i18n.language)
        : `${formatYmdDisplay(due.date, i18n.language)}, ${formatTimeOfDay(due.minutes)}`
      : null
  const supporting = [job.givenBy ? t('agenda.givenBy', { name: job.givenBy }) : null].filter(Boolean)
  return (
    <li className="@container list-none" data-testid="planner-job-row" data-job-id={job.id} data-health={entry.health} data-status={job.status}>
      <div
        role="button"
        tabIndex={0}
        aria-current={selected ? 'true' : undefined}
        onClick={() => onOpen(job.id)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onOpen(job.id)
          }
        }}
        className={cn(
          'group/row flex min-h-16 w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors duration-(--duration-1) ease-out',
          'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring',
          selected ? 'bg-selection night:ring-2 night:ring-inset night:ring-selection-edge' : 'hover:bg-state-hover active:bg-state-pressed',
        )}
      >
        {context === 'day' ? <TimeCell minutes={entry.minutes} muted={done} /> : null}
        <span className="flex min-w-0 flex-1 flex-col gap-1 @min-[34rem]:flex-row @min-[34rem]:items-start @min-[34rem]:justify-between @min-[34rem]:gap-4">
          <span className="flex min-w-0 flex-col gap-1">
            <span className={cn('text-body-lg break-words', done ? 'text-text-muted line-through decoration-1' : selected ? 'font-strong text-accent-text' : 'text-text')} data-testid="planner-job-title">
              {job.title || t('detail.untitled')}
            </span>
            {when || supporting.length > 0 ? (
              <span className="flex flex-col text-label text-text-muted">
                {when ? (
                  // The date and time are one figure (DESIGN.md, mono rule): "Due" in the UI face, "13 Dec 2026, 16:00" in mono.
                  <span data-testid="planner-job-due">
                    <Trans t={t} i18nKey="agenda.dueOn" values={{ when }} components={{ when: <span className="numerals whitespace-nowrap" /> }} />
                  </span>
                ) : null}
                {supporting.map((line) => (
                  <span key={line}>{line}</span>
                ))}
              </span>
            ) : null}
          </span>
          <span className="flex shrink-0 flex-wrap items-center gap-2 empty:hidden @min-[34rem]:justify-end @min-[34rem]:pt-0.5">
            <JobHealthChip job={job} nowMs={nowMs} />
            <JobStatusTag status={job.status} />
            <PriorityTag job={job} />
          </span>
        </span>
        {chevron ? <ChevronRight aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0 text-text-faint group-active/row:text-text-muted" /> : null}
      </div>
    </li>
  )
}

function WatchRow({ watch }: { watch: AgendaWatch }) {
  const { t } = useTranslation('planner')
  return (
    <li className="list-none bg-surface-inset" data-testid="planner-watch-row" data-active={watch.active || undefined}>
      <div className="flex min-h-14 items-center gap-3 px-4 py-2">
        <TimeCell minutes={watch.startMin} muted />
        <ShipWheel aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-text-muted" />
        <span className="min-w-0 flex-1 text-body text-text">
          <Figures text={t('agenda.watchUntil', { end: formatMinute(watch.endMin) })} />
        </span>
        {watch.active ? <StatusChip kind="info" size="sm" label={t('agenda.onWatch')} /> : null}
      </div>
    </li>
  )
}

/**
 * Week view: the daily watches once, not seven times over. The icon keeps to the first line, and each
 * "04:00–08:00" stays whole when the line wraps on a phone.
 */
function WeekWatches({ blocks, pattern }: { blocks: readonly WatchBlock[]; pattern: string | null }) {
  const { t } = useTranslation('planner')
  if (pattern === null || pattern === 'none' || blocks.length === 0) return null
  const times = (
    <span>
      {blocks.map((b, index) => (
        <Fragment key={`${b.startMin}-${b.endMin}`}>
          {index > 0 ? ', ' : null}
          <span className="numerals whitespace-nowrap">{`${formatMinute(b.startMin)}–${formatMinute(b.endMin)}`}</span>
        </Fragment>
      ))}
    </span>
  )
  return (
    <p className="flex items-start gap-2 text-body text-text-muted" data-testid="planner-week-watches">
      <ShipWheel aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0" />
      <span className="min-w-0">
        <Trans t={t} i18nKey="agenda.watchesDaily" components={{ times }} />
      </span>
    </p>
  )
}

/** Where the watches come from, and the way to change them (the Ship tab owns the schedule). */
function WatchSource({ pattern, onChange }: { pattern: string | null; onChange: (() => void) | null }) {
  const { t } = useTranslation('planner')
  return (
    <div className="flex flex-col items-start gap-1 border-t border-divider pt-4" data-testid="planner-watch-source">
      <p className="text-body text-text-muted">{pattern === null ? t('watches.none') : pattern === 'none' ? t('watches.dayWork') : t('watches.source')}</p>
      {onChange ? (
        <Button variant="ghost" leadingIcon={Pencil} onClick={onChange} className="-ml-3" data-testid="planner-change-watches">
          {pattern === null ? t('watches.set') : t('watches.change')}
        </Button>
      ) : null}
    </div>
  )
}
