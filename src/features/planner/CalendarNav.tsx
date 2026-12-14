import { useEffect, useRef, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { haptics } from '@/data/platform/haptics'
import { Button, IconButton, keepTogether } from '@/design/components'
import { cn } from '@/design/cn'
import { longMonthNames, shortMonthNames } from '@/design/dates'
import { CalendarDays, ChevronLeft, ChevronRight, TriangleAlert } from '@/design/icons'
import { type DayMarks, monthGrid, weekDays } from '@/domain/jobOrders'
import type { Ymd } from '@/domain/types'
import { addDaysYmd, parseYmd } from '@/domain/ymd'

import type { PlannerView } from './model'

export interface CalendarNavProps {
  /** Month grid or week strip. */
  shape: 'month' | 'week'
  /** The agenda's range, highlighted in the calendar (a whole week in the Week view). */
  view: PlannerView
  selected: Ymd
  today: Ymd
  marks: ReadonlyMap<Ymd, DayMarks>
  onSelect: (day: Ymd) => void
  /** Page the calendar: a month (grid) or a week (strip). */
  onPage: (direction: -1 | 1) => void
  className?: string
}

/** Short weekday names, Monday first (`Mon` … `Sun`), from the UI locale. */
function weekdayNames(language: string, style: 'short' | 'long'): string[] {
  let format: Intl.DateTimeFormat
  try {
    format = new Intl.DateTimeFormat(language, { weekday: style, timeZone: 'UTC' })
  } catch {
    format = new Intl.DateTimeFormat('en', { weekday: style, timeZone: 'UTC' })
  }
  // 2001-01-01 was a Monday.
  return Array.from({ length: 7 }, (_, i) => format.format(new Date(Date.UTC(2001, 0, 1 + i))).replace(/\.$/, ''))
}

function dayNumber(day: Ymd): number {
  return parseYmd(day)?.day ?? 0
}

/**
 * The calendar: a month grid (Month view) or a week strip (Day and Week views), Monday first, on the
 * ship's date. Today is framed and named; the selected day (or week) is the selection fill. Under each
 * date: the overdue mark (TriangleAlert, the overdue glyph) or the count of open job orders due that day.
 * One tab stop: arrow keys move the day (DeX), Home and End jump to the week's ends.
 */
export function CalendarNav({ shape, view, selected, today, marks, onSelect, onPage, className }: CalendarNavProps) {
  const { t, i18n } = useTranslation('planner')
  const language = i18n.language
  const gridRef = useRef<HTMLDivElement>(null)
  const focusAfterMove = useRef(false)
  const shortDays = weekdayNames(language, 'short')
  const longDays = weekdayNames(language, 'long')
  const months = longMonthNames(language)
  const shortMonths = shortMonthNames(language)
  const sel = parseYmd(selected)
  const weeks = shape === 'month' ? monthGrid(selected) : [weekDays(selected).map((day) => ({ day, inMonth: true }))]

  useEffect(() => {
    if (!focusAfterMove.current) return
    focusAfterMove.current = false
    gridRef.current?.querySelector<HTMLButtonElement>('[data-selected="true"]')?.focus()
  }, [selected])

  const move = (days: number): void => {
    const next = addDaysYmd(selected, days)
    if (!next) return
    focusAfterMove.current = true
    onSelect(next)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    const step = steps[event.key]
    if (step !== undefined) {
      event.preventDefault()
      move(step)
    }
  }

  const week = weekDays(selected)
  const first = week[0] ?? selected
  const last = week[6] ?? selected
  const title =
    shape === 'month' && sel
      ? `${months[sel.month - 1] ?? ''} ${sel.year}`
      : rangeTitle(first, last, shortMonths)
  const showToday = selected !== today

  const dayLabel = (day: Ymd): string => {
    const p = parseYmd(day)
    const mark = marks.get(day)
    const parts = [p ? `${longDays[(new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay() + 6) % 7] ?? ''} ${p.day} ${months[p.month - 1] ?? ''} ${p.year}` : day]
    if (day === today) parts.push(t('calendar.today'))
    if (mark?.overdue) parts.push(t('calendar.overdueCount', { count: mark.overdue }))
    if (mark?.open) parts.push(t('calendar.openCount', { count: mark.open }))
    return parts.join(', ')
  }

  return (
    <section aria-label={t('calendar.label')} data-testid="planner-calendar" data-shape={shape} className={cn('flex flex-col gap-2', className)}>
      <div className="flex min-h-12 flex-wrap items-center gap-x-1 gap-y-0">
        <h2 className="min-w-36 flex-1 text-body-lg font-strong text-text" data-testid="planner-calendar-title">
          {/* A title, not a data line: the UI face throughout (its figures are tabular), never mono digits beside a sans month. */}
          <span className="whitespace-nowrap">{keepTogether(title)}</span>
        </h2>
        <div className="ml-auto flex items-center gap-1">
          {showToday ? (
            <Button variant="ghost" leadingIcon={CalendarDays} onClick={() => onSelect(today)} data-testid="planner-today">
              {t('calendar.goToday')}
            </Button>
          ) : null}
          <IconButton icon={ChevronLeft} label={shape === 'month' ? t('calendar.prevMonth') : t('calendar.prevWeek')} onClick={() => onPage(-1)} data-testid="planner-prev" />
          <IconButton icon={ChevronRight} label={shape === 'month' ? t('calendar.nextMonth') : t('calendar.nextWeek')} onClick={() => onPage(1)} data-testid="planner-next" />
        </div>
      </div>

      <div ref={gridRef} role="grid" aria-label={title} onKeyDown={onKeyDown} className="flex flex-col gap-1">
        <div role="row" className="grid grid-cols-7 gap-1">
          {shortDays.map((name, i) => (
            <span key={name} role="columnheader" aria-label={longDays[i]} className={cn('text-center text-caption font-strong text-text-muted', shape === 'week' && 'visually-hidden')}>
              {name}
            </span>
          ))}
        </div>
        {weeks.map((row) => (
          <div key={row[0]?.day} role="row" className="grid grid-cols-7 gap-1">
            {row.map(({ day, inMonth }) => {
              const mark = marks.get(day)
              const isSelected = day === selected
              const inRange = shape === 'month' && view === 'week' && week.includes(day)
              const isToday = day === today
              return (
                <div key={day} role="gridcell" aria-selected={isSelected}>
                  <button
                    type="button"
                    data-testid="planner-day"
                    data-day={day}
                    data-selected={isSelected ? 'true' : undefined}
                    data-today={isToday ? 'true' : undefined}
                    aria-label={dayLabel(day)}
                    aria-current={isToday ? 'date' : undefined}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => {
                      void haptics.selection()
                      onSelect(day)
                    }}
                    className={cn(
                      'relative flex w-full cursor-pointer flex-col items-center justify-start gap-0.5 rounded-button border-2 px-1 pt-1.5 pb-1 transition-colors duration-(--duration-1) ease-out',
                      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
                      shape === 'week' ? 'min-h-18' : 'min-h-14',
                      isToday ? 'border-accent' : 'border-transparent',
                      isSelected
                        ? 'bg-selection text-accent-text night:ring-2 night:ring-inset night:ring-selection-edge'
                        : inRange
                          ? 'bg-accent-muted text-text hover:bg-accent-muted-pressed'
                          : 'text-text hover:bg-state-hover active:bg-state-pressed',
                    )}
                  >
                    {shape === 'week' ? <span className={cn('text-caption font-strong', isSelected ? 'text-accent-text' : 'text-text-muted')}>{shortDays[(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7]}</span> : null}
                    <span className={cn('numerals text-body-lg leading-6', isToday || isSelected ? 'font-strong' : 'font-figure', !inMonth && !isSelected && 'text-text-faint')}>{dayNumber(day)}</span>
                    <DayMark mark={mark} />
                  </button>
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </section>
  )
}

/** Under the date: the overdue glyph with its count, else the count of open jobs; nothing for a free day. */
function DayMark({ mark }: { mark: DayMarks | undefined }) {
  if (mark?.overdue) {
    return (
      <span aria-hidden className="inline-flex items-center gap-0.5 text-status-overdue-fg" data-mark="overdue">
        <TriangleAlert size={14} strokeWidth={2.5} />
        <span className="numerals text-caption font-strong">{mark.overdue}</span>
      </span>
    )
  }
  if (mark?.open) {
    return (
      <span aria-hidden className="numerals inline-flex min-w-5 items-center justify-center rounded-pill border border-border-strong px-1 text-caption font-strong text-text-muted" data-mark="open">
        {mark.open}
      </span>
    )
  }
  return <span aria-hidden className="h-5" />
}

/** "14 – 20 Dec 2026", "28 Dec 2026 – 03 Jan 2027". */
function rangeTitle(first: Ymd, last: Ymd, shortMonths: readonly string[]): string {
  const a = parseYmd(first)
  const b = parseYmd(last)
  if (!a || !b) return ''
  const pad = (n: number): string => String(n).padStart(2, '0')
  if (a.year !== b.year) return `${pad(a.day)} ${shortMonths[a.month - 1]} ${a.year} – ${pad(b.day)} ${shortMonths[b.month - 1]} ${b.year}`
  if (a.month !== b.month) return `${pad(a.day)} ${shortMonths[a.month - 1]} – ${pad(b.day)} ${shortMonths[b.month - 1]} ${b.year}`
  return `${pad(a.day)} – ${pad(b.day)} ${shortMonths[b.month - 1]} ${b.year}`
}
