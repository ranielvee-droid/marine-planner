// @vitest-environment node
import { describe, expect, it } from 'vitest'

import {
  DUE_SOON_MS,
  MS_PER_HOUR,
  buildAgenda,
  compareByUrgency,
  dayMarks,
  dueInSpan,
  isDueSoon,
  isOverdue,
  isoWeekday,
  jobOrderHealth,
  jobsDueOn,
  localParts,
  momentEndMs,
  momentFromInput,
  monthGrid,
  overdueSpan,
  parseShipDate,
  parseTimeOfDay,
  reminderAt,
  shiftMonth,
  shipDateAt,
  shipMoment,
  spanOf,
  startOfWeek,
  tidyGivenBy,
  weekDays,
} from './jobOrders'
import type { JobOrder, ShipMoment } from './types'

const NOW = Date.parse('2026-12-14T08:00:00.000Z')
const at = (iso: string): number => Date.parse(iso)

function job(over: Partial<JobOrder> & { due: ShipMoment }): JobOrder {
  return {
    id: over.id ?? 'j',
    personId: 'p',
    assignmentId: null,
    title: over.title ?? 'Job',
    details: null,
    givenBy: null,
    start: null,
    status: 'to_do',
    doneAt: null,
    notes: null,
    reminder: 'none',
    priority: 'normal',
    createdAt: 't',
    updatedAt: 't',
    ...over,
  }
}
const timed = (iso: string, offsetMinutes = 0): ShipMoment => ({ at: iso, offsetMinutes, hasTime: true })
const day = (date: string, offsetMinutes = 0): ShipMoment => shipMoment(date, null, offsetMinutes)!

describe('typed input (Postel)', () => {
  it('reads times in the forms people type, and refuses impossible ones', () => {
    const ok: Array<[string, number | null]> = [
      ['', null],
      ['   ', null],
      ['14:30', 870],
      ['14.30', 870],
      ['14h30', 870],
      ['1430', 870],
      ['1430 hrs', 870],
      ['1400h', 840],
      ['930', 570],
      ['9', 540],
      ['0', 0],
      ['00:00', 0],
      ['23:59', 1439],
      ['2pm', 840],
      ['2:30 PM', 870],
      ['2.30 p.m.', 870],
      ['12 am', 0],
      ['12pm', 720],
      ['7a', 420],
      ['14:30:00', 870],
    ]
    for (const [raw, minutes] of ok) expect(parseTimeOfDay(raw), raw).toEqual({ ok: true, minutes })
    for (const raw of ['24:00', '25', '14:60', '13pm', '0am', '12345', 'noon', '14:3', '-1:00', 'x14:30']) {
      expect(parseTimeOfDay(raw).ok, raw).toBe(false)
    }
    expect(parseTimeOfDay(null)).toEqual({ ok: true, minutes: null })
  })

  it('reads dates in the forms people type', () => {
    for (const raw of ['2026-12-14', '20261214', '14/12/2026', '14.12.2026', '14 Dec 2026', '14 December 2026', 'Dec 14, 2026']) {
      expect(parseShipDate(raw), raw).toBe('2026-12-14')
    }
    for (const raw of ['', '14/12/26', '2026-02-30', 'tomorrow']) expect(parseShipDate(raw), raw).toBeNull()
  })

  it('tidies the given-by text', () => {
    expect(tidyGivenBy('  Chief   Mate ')).toBe('Chief Mate')
    expect(tidyGivenBy('   ')).toBeNull()
    expect(tidyGivenBy(null)).toBeNull()
    expect(tidyGivenBy('x'.repeat(150))).toHaveLength(100)
  })
})

describe('ship moments', () => {
  it('keeps the UTC instant and the offset used; a whole day starts at 00:00 ship time', () => {
    expect(shipMoment('2026-12-14', 14 * 60 + 30, 480)).toEqual({ at: '2026-12-14T06:30:00.000Z', offsetMinutes: 480, hasTime: true })
    expect(shipMoment('2026-12-14', null, -300)).toEqual({ at: '2026-12-14T05:00:00.000Z', offsetMinutes: -300, hasTime: false })
    expect(shipMoment('2026-02-30', 0, 0)).toBeNull()
    expect(shipMoment('2026-12-14', 1440, 0)).toBeNull()
    // Offsets beyond ±14 h are clamped, never stored as given.
    expect(shipMoment('2026-12-14', 0, 99_999)?.offsetMinutes).toBe(840)
    expect(momentFromInput({ date: '14/12/2026', time: '2 pm', offsetMinutes: 60 })).toEqual({ at: '2026-12-14T13:00:00.000Z', offsetMinutes: 60, hasTime: true })
    expect(momentFromInput({ date: 'soon', offsetMinutes: 0 })).toBeNull()
  })

  it('shows a timed moment on the ship clock of today; a whole day stays the day it was given', () => {
    const m = shipMoment('2026-12-14', 23 * 60, 480)!
    expect(localParts(m)).toEqual({ date: '2026-12-14', minutes: 1380 })
    // The clocks were advanced one hour: 23:00 becomes 00:00 the next day.
    expect(localParts(m, 540)).toEqual({ date: '2026-12-15', minutes: 0 })
    expect(localParts(day('2026-12-14', 480), -600)).toEqual({ date: '2026-12-14', minutes: null })
    expect(shipDateAt(at('2026-12-14T20:00:00.000Z'), 300)).toBe('2026-12-15')
    expect(momentEndMs(day('2026-12-14'))).toBe(at('2026-12-15T00:00:00.000Z'))
  })
})

describe('health', () => {
  it('is overdue once the due moment has passed and the job is not done', () => {
    const late = job({ due: timed('2026-12-14T07:59:00.000Z') })
    expect(isOverdue(late, NOW)).toBe(true)
    expect(jobOrderHealth(late, NOW)).toBe('overdue')
    expect(isOverdue({ ...late, status: 'done' }, NOW)).toBe(false)
    expect(jobOrderHealth({ ...late, status: 'done' }, NOW)).toBe('done')
    // At the due minute it is due, not overdue.
    expect(isOverdue(job({ due: timed('2026-12-14T08:00:00.000Z') }), NOW)).toBe(false)
    // A whole-day job is overdue only after its day.
    expect(isOverdue(job({ due: day('2026-12-14') }), NOW)).toBe(false)
    expect(isOverdue(job({ due: day('2026-12-13') }), NOW)).toBe(true)
  })

  it('is due soon within 24 h, open beyond', () => {
    expect(isDueSoon(job({ due: timed('2026-12-15T08:00:00.000Z') }), NOW)).toBe(true)
    expect(isDueSoon(job({ due: timed('2026-12-15T08:01:00.000Z') }), NOW)).toBe(false)
    expect(jobOrderHealth(job({ due: timed('2026-12-16T08:00:00.000Z') }), NOW)).toBe('open')
    expect(isDueSoon(job({ due: timed('2026-12-14T09:00:00.000Z') }), NOW, MS_PER_HOUR / 2)).toBe(false)
    expect(DUE_SOON_MS).toBe(24 * MS_PER_HOUR)
  })

  it('says how late or how soon in one unit', () => {
    expect(spanOf(30_000)).toEqual({ unit: 'min', count: 1 })
    expect(spanOf(45 * 60_000)).toEqual({ unit: 'min', count: 45 })
    expect(spanOf(3 * MS_PER_HOUR + 1)).toEqual({ unit: 'h', count: 3 })
    expect(spanOf(50 * MS_PER_HOUR)).toEqual({ unit: 'd', count: 2 })
    expect(overdueSpan(job({ due: timed('2026-12-13T16:00:00.000Z') }), NOW)).toEqual({ unit: 'h', count: 16 })
    expect(overdueSpan(job({ due: timed('2026-12-15T16:00:00.000Z') }), NOW)).toBeNull()
    expect(dueInSpan(job({ due: timed('2026-12-14T10:30:00.000Z') }), NOW)).toEqual({ unit: 'h', count: 2 })
    expect(dueInSpan(job({ due: timed('2026-12-14T10:30:00.000Z'), status: 'done' }), NOW)).toBeNull()
  })

  it('sorts most urgent first', () => {
    const a = job({ id: 'a', title: 'a', due: timed('2026-12-20T00:00:00.000Z') })
    const b = job({ id: 'b', title: 'b', due: timed('2026-12-10T00:00:00.000Z') })
    const c = job({ id: 'c', title: 'c', due: timed('2026-12-14T12:00:00.000Z') })
    const d = job({ id: 'd', title: 'd', due: timed('2026-12-01T00:00:00.000Z'), status: 'done' })
    expect([a, b, c, d].sort((x, y) => compareByUrgency(x, y, NOW)).map((j) => j.id)).toEqual(['b', 'c', 'a', 'd'])
  })
})

describe('reminders', () => {
  const due = timed('2026-12-15T06:30:00.000Z', 480)
  it('fires at the due time, 1 h or 1 day before; never for none or done', () => {
    expect(reminderAt(job({ due, reminder: 'at_due' }), 9)?.toISOString()).toBe('2026-12-15T06:30:00.000Z')
    expect(reminderAt(job({ due, reminder: 'hour_before' }), 9)?.toISOString()).toBe('2026-12-15T05:30:00.000Z')
    expect(reminderAt(job({ due, reminder: 'day_before' }), 9)?.toISOString()).toBe('2026-12-14T06:30:00.000Z')
    expect(reminderAt(job({ due, reminder: 'none' }), 9)).toBeNull()
    expect(reminderAt(job({ due, reminder: 'at_due', status: 'done' }), 9)).toBeNull()
  })

  it('a whole-day job counts from the alert hour on its day', () => {
    expect(reminderAt(job({ due: day('2026-12-15', 480), reminder: 'at_due' }), 9)?.toISOString()).toBe('2026-12-15T01:00:00.000Z')
    expect(reminderAt(job({ due: day('2026-12-15', 0), reminder: 'hour_before' }), 99)?.toISOString()).toBe('2026-12-15T22:00:00.000Z')
  })
})

describe('calendar ranges', () => {
  it('weeks start on Monday', () => {
    expect(isoWeekday('2026-12-14')).toBe(1)
    expect(isoWeekday('2026-12-20')).toBe(7)
    expect(startOfWeek('2026-12-20')).toBe('2026-12-14')
    expect(weekDays('2026-12-16')).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'])
    expect(weekDays('2027-01-01')[0]).toBe('2026-12-28')
  })

  it('a month is whole weeks, with the edge days marked outside the month', () => {
    const grid = monthGrid('2026-12-14')
    expect(grid).toHaveLength(5)
    expect(grid[0]?.[0]).toEqual({ day: '2026-11-30', inMonth: false })
    expect(grid[4]?.[6]).toEqual({ day: '2027-01-03', inMonth: false })
    expect(grid.flat().filter((c) => c.inMonth)).toHaveLength(31)
    expect(monthGrid('2027-02-01')).toHaveLength(4)
    expect(monthGrid('2026-08-01')).toHaveLength(6)
    expect(shiftMonth('2027-01-31', 1)).toBe('2027-02-28')
    expect(shiftMonth('2027-01-15', -1)).toBe('2026-12-15')
  })
})

describe('agenda', () => {
  const blocks = [
    { startMin: 16 * 60, endMin: 20 * 60 },
    { startMin: 4 * 60, endMin: 8 * 60 },
  ]
  const jobs = [
    job({ id: 'late', title: 'Pilot ladder', due: timed('2026-12-13T16:00:00.000Z') }),
    job({ id: 'charts', title: 'Charts', status: 'in_progress', due: timed('2026-12-16T17:00:00.000Z') }),
    job({ id: 'board', title: 'Notice board', due: day('2026-12-14') }),
    job({ id: 'noon', title: 'Noon report', due: timed('2026-12-14T12:00:00.000Z') }),
    job({ id: 'four', title: 'At four', due: timed('2026-12-14T04:00:00.000Z'), status: 'done', doneAt: '2026-12-14T04:00:00.000Z' }),
  ]

  it('pins overdue first, keeps in-progress work in sight, and merges watches and jobs in time order', () => {
    const agenda = buildAgenda({ days: ['2026-12-14'], jobs, blocks, nowMs: at('2026-12-14T05:00:00.000Z'), offsetMinutes: 0, showDone: true })
    expect(agenda.overdue.map((e) => e.job.id)).toEqual(['late'])
    expect(agenda.inProgress.map((e) => e.job.id)).toEqual(['charts'])
    const [today] = agenda.days
    expect(today?.isToday).toBe(true)
    expect(today?.entries.map((e) => (e.kind === 'watch' ? `w${e.startMin / 60}${e.active ? '*' : ''}` : e.job.id))).toEqual(['w4*', 'four', 'noon', 'w16', 'board'])
  })

  it('hides done jobs when asked, and never lists an overdue or in-progress job twice', () => {
    const week = ['2026-12-14', '2026-12-15', '2026-12-16']
    const agenda = buildAgenda({ days: week, jobs, blocks: [], nowMs: NOW, offsetMinutes: 0, showDone: false })
    expect(agenda.inProgress).toEqual([])
    expect(agenda.days[0]?.jobs.map((e) => e.job.id)).toEqual(['noon', 'board'])
    expect(agenda.days[2]?.jobs.map((e) => e.job.id)).toEqual(['charts'])
    expect(agenda.days.flatMap((d) => d.jobs).some((e) => e.job.id === 'late')).toBe(false)
    expect(agenda.days[1]?.isToday).toBe(false)
  })

  it('places jobs on the ship date of today’s clock', () => {
    const agenda = buildAgenda({ days: ['2026-12-14', '2026-12-15'], jobs: [job({ id: 'n', due: timed('2026-12-14T20:00:00.000Z') })], blocks: [], nowMs: NOW, offsetMinutes: 300, showDone: true })
    expect(agenda.days[1]?.jobs.map((e) => [e.job.id, e.minutes])).toEqual([['n', 60]])
  })

  it('marks the calendar days and lists today’s duties', () => {
    const marks = dayMarks(jobs, NOW, 0)
    expect(marks.get('2026-12-13')).toEqual({ open: 0, overdue: 1, done: 0 })
    expect(marks.get('2026-12-14')).toEqual({ open: 2, overdue: 0, done: 1 })
    expect(jobsDueOn(jobs, '2026-12-14', NOW, 0).map((e) => e.job.id)).toEqual(['four', 'noon', 'board'])
    expect(jobsDueOn(jobs, '2026-12-14', NOW, 0, false).map((e) => e.job.id)).toEqual(['noon', 'board'])
  })
})
