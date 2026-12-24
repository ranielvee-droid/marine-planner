import { describe, expect, it } from 'vitest'

import { dayStart } from '@/domain/restHours'
import type { RestDay, WatchSchedule } from '@/domain/types'
import { addDaysYmd } from '@/domain/ymd'

import { clockFrom, decimalHours, defaultOffset, exportRows, fillableDays, isMonth, monthDays, monthRange, monthRows, monthSummary, planOf, restNow, restNowState, shipClock, stepMonth } from '../model'

const WATCH_8_12 = [
  { startMin: 480, endMin: 720 },
  { startMin: 1200, endMin: 1440 },
]
let n = 0
function day(date: string, work: RestDay['work'] = WATCH_8_12, more: Partial<RestDay> = {}): RestDay {
  n += 1
  return { id: `r${n}`, personId: 'p', assignmentId: null, day: date, offsetMinutes: 0, work, comment: null, confirmedAt: 'x', createdAt: '', updatedAt: '', ...more }
}
const range = (from: string, count: number, work = WATCH_8_12) => Array.from({ length: count }, (_, i) => day(addDaysYmd(from, i)!, work))
const at = (date: string, hour: number, offset = 0) => dayStart(date, offset)! + hour * 60
const schedule = { pattern: '8-12', blocks: WATCH_8_12 } as WatchSchedule

describe('months and names', () => {
  it('steps over the year and lists every date', () => {
    expect(stepMonth('2026-12', 1)).toBe('2027-01')
    expect(stepMonth('2027-01', -1)).toBe('2026-12')
    expect(monthDays('2028-02')).toHaveLength(29)
    expect(monthRange('2026-12')).toEqual({ from: '2026-11-22', to: '2027-01-03' })
    expect([isMonth('2026-12'), isMonth('2026-13'), isMonth('26-1')]).toEqual([true, false, false])
  })
  it('reads the clock from the address, within the ship’s range', () => {
    const read = (v: string) => clockFrom(new URLSearchParams({ clock: v }))
    expect([read('-720'), read('480'), read('900'), read('x')]).toEqual([-720, 480, null, null])
  })
  it('names an instant by the ship’s clock', () => {
    expect(shipClock(at('2026-12-24', 23), 120)).toEqual({ day: '2026-12-25', minutes: 60 })
    expect(shipClock(at('2026-12-24', 1), -120)).toEqual({ day: '2026-12-23', minutes: 1380 })
  })
  it('rounds hours down, so a figure never looks better than it is', () => {
    expect([decimalHours(630), decimalHours(599), decimalHours(4620)]).toEqual(['10.5', '9.9', '77.0'])
  })
})

describe('a new day’s clock', () => {
  const days = [day('2026-12-05', [], { offsetMinutes: 180 }), day('2026-12-15', [], { offsetMinutes: 60 })]
  it('is the ship’s time now for today and later, and the nearest recorded day’s for the past', () => {
    expect(defaultOffset('2026-12-24', days, '2026-12-24', 0)).toBe(0)
    expect(defaultOffset('2026-12-30', days, '2026-12-24', 0)).toBe(0)
    expect(defaultOffset('2026-12-08', days, '2026-12-24', 0)).toBe(180)
    expect(defaultOffset('2026-12-10', days, '2026-12-24', 0)).toBe(180)
    expect(defaultOffset('2026-12-14', days, '2026-12-24', 0)).toBe(60)
    expect(defaultOffset('2026-12-23', days, '2026-12-24', 0)).toBe(0)
  })
})

describe('monthRows', () => {
  const now = at('2026-12-24', 10)
  const base = { month: '2026-12', now, today: '2026-12-24', offsetMinutes: 0, plan: planOf(schedule, 0) }

  it('lists the month latest first and tells recorded, missing and later days apart', () => {
    const rows = monthRows({ ...base, days: range('2026-12-10', 14).filter((d) => d.day !== '2026-12-20') })
    expect(rows).toHaveLength(31)
    expect(rows[0]).toMatchObject({ day: '2026-12-31', kind: 'ahead' })
    const kinds = Object.fromEntries(rows.map((r) => [r.day.slice(8), r.kind]))
    expect([kinds['25'], kinds['24'], kinds['23'], kinds['20'], kinds['09']]).toEqual(['ahead', 'missing', 'recorded', 'missing', 'missing'])
    expect(monthSummary(rows, '2026-12-10')).toEqual({ recorded: 13, missing: 2, breaches: 0, toConfirm: 0 })
    expect(fillableDays(rows, '2026-12-10').map((r) => r.day)).toEqual(['2026-12-20', '2026-12-24'])
    expect(fillableDays(rows, null)).toEqual([])
  })

  it('asks to confirm a planned day only once it is over', () => {
    const days = [day('2026-12-23', WATCH_8_12, { confirmedAt: null }), day('2026-12-24', WATCH_8_12, { confirmedAt: null })]
    const rows = monthRows({ ...base, days })
    expect(rows.filter((r) => r.toConfirm).map((r) => r.day)).toEqual(['2026-12-23'])
  })

  it('a record that cannot be read is not recorded', () => {
    const rows = monthRows({ ...base, days: [day('2026-12-23', null)] })
    const row = rows.find((r) => r.day === '2026-12-23')
    expect(row).toMatchObject({ kind: 'missing', toConfirm: false })
    expect(row?.checked?.state).toBe('none')
    // It is there, so filling never overwrites it.
    expect(fillableDays(rows, '2026-12-23').map((r) => r.day)).toEqual(['2026-12-24'])
  })

  it('keeps both days of a date repeated at the date line, and offers today again', () => {
    const east = [day('2026-12-08', [], { offsetMinutes: 720 }), day('2026-12-08', [], { offsetMinutes: -720 })]
    const rows = monthRows({ ...base, days: east })
    expect(rows.filter((r) => r.day === '2026-12-08').map((r) => [r.key, r.clock])).toEqual([
      ['2026-12-08@-720', -720],
      ['2026-12-08@720', 720],
    ])
    const crossing = monthRows({ ...base, now: at('2026-12-08', 2, -720), today: '2026-12-08', offsetMinutes: -720, days: east.slice(0, 1) })
    expect(crossing.filter((r) => r.day === '2026-12-08').map((r) => [r.kind, r.clock])).toEqual([
      ['missing', -720],
      ['recorded', 720],
    ])
  })

  it('marks a date skipped at the date line', () => {
    const rows = monthRows({ ...base, days: [day('2026-12-08', [], { offsetMinutes: -720 }), day('2026-12-10', [], { offsetMinutes: 720 })] })
    expect(rows.find((r) => r.day === '2026-12-09')?.kind).toBe('skipped')
    const usual = monthRows({ ...base, days: [day('2026-12-08'), day('2026-12-10')] })
    expect(usual.find((r) => r.day === '2026-12-09')?.kind).toBe('missing')
  })
})

describe('restNow', () => {
  const plan = planOf(schedule, 0)
  it('says when to stop, from what is recorded', () => {
    const now = at('2026-12-24', 10)
    const status = restNow(range('2026-12-10', 15), now, plan)
    // 08–12 and 20–24: working on from 08:00 leaves 14 h by the 24-hour count at 18:00.
    expect(status.stop).toMatchObject({ state: 'ok', at: at('2026-12-24', 18), weekKnown: true })
    expect(status.last24).toEqual({ rest: 960, unknown: 0 })
    expect(status.last7).toEqual({ rest: 7 * 960, unknown: 0 })
    expect(status.ahead).toBeNull()
    expect(restNowState(status, now)).toBe('ok')
    // Working on past the watch, two hours before the limit.
    const on = at('2026-12-24', 16.5)
    const long = [...range('2026-12-10', 14), day('2026-12-24', [{ startMin: 480, endMin: 1020 }])]
    expect(restNowState(restNow(long, on, null), on)).toBe('soon')
    // At rest the same hour is no alarm.
    expect(restNowState(restNow(range('2026-12-10', 15), on, null), on)).toBe('ok')
  })
  it('needs the last 24 h, and starts with nothing', () => {
    const now = at('2026-12-24', 10)
    expect(restNowState(restNow([], now, plan), now)).toBe('start')
    expect(restNowState(restNow(range('2026-12-10', 10), now, plan), now)).toBe('unknown')
  })
  it('warns of a breach the planned watches lead to, and says when it is one', () => {
    // 08:00 to 18:30: at 18:00 the last 24 h hold just 10 h of rest (18:00 to 20:00 and 00:00 to 08:00), and work goes on.
    const long = [...range('2026-12-10', 14), day('2026-12-24', [{ startMin: 480, endMin: 1110 }, { startMin: 1200, endMin: 1440 }])]
    const now = at('2026-12-24', 10)
    const status = restNow(long, now, plan)
    expect(status.ahead).toEqual({ rule: 'day', at: at('2026-12-24', 18) })
    expect(restNowState(status, now)).toBe('ahead')
    const late = at('2026-12-24', 23.75)
    expect(restNowState(restNow(long, late, plan), late)).toBe('breached')
  })
})

describe('exportRows', () => {
  it('prints the month first day first, leaves missing days blank and marks what broke', () => {
    const days = [...range('2026-12-01', 9), day('2026-12-10', [{ startMin: 0, endMin: 960 }], { comment: 'Berthing' }), day('2026-12-12', WATCH_8_12, { confirmedAt: null })]
    const rows = exportRows({ month: '2026-12', days, now: at('2026-12-12', 10), today: '2026-12-12', offsetMinutes: 0, plan: null })
    expect(rows).toHaveLength(31)
    expect(rows[0]).toMatchObject({ day: '2026-12-01', kind: 'recorded', rest: 960, incomplete: true, breaches: [] })
    expect(rows[8]).toMatchObject({ rest: 960, least24: 960, least7: 6720, incomplete: false })
    expect(rows[9]).toMatchObject({ kind: 'recorded', rest: 480, comment: 'Berthing' })
    expect(rows[9]?.breaches).toContain('day')
    expect(rows[10]).toMatchObject({ kind: 'missing', rest: null, work: [] })
    // Today is not over: a plan is never printed as a record.
    expect(rows[11]).toMatchObject({ kind: 'open', work: [], rest: null })
    expect(rows[0]?.rests).toEqual([
      { startMin: 0, endMin: 480 },
      { startMin: 720, endMin: 1200 },
    ])
  })
})
