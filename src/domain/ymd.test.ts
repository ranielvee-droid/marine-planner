import { describe, expect, it } from 'vitest'
import { addDaysYmd, addMonthsYmd, compareYmd, daysInMonth, diffDaysYmd, formatYmd, isValidYmd, parseYmd, todayYmd, ymdFromDate, ymdToUtcMs } from './ymd'

describe('parseYmd / isValidYmd', () => {
  it('accepts real calendar dates', () => {
    expect(parseYmd('2026-12-12')).toEqual({ year: 2026, month: 12, day: 12 })
    expect(isValidYmd('2024-02-29')).toBe(true)
  })

  it('rejects malformed or impossible dates', () => {
    for (const bad of ['2026-1-1', '2026-13-01', '2026-02-30', '2023-02-29', '2026-00-10', '12/12/2026', '', '2026-12-12T00:00:00Z']) {
      expect(isValidYmd(bad), bad).toBe(false)
    }
    expect(isValidYmd(null)).toBe(false)
    expect(isValidYmd(20261212)).toBe(false)
  })
})

describe('formatYmd / ymdFromDate / todayYmd', () => {
  it('zero-pads parts', () => {
    expect(formatYmd({ year: 2026, month: 1, day: 5 })).toBe('2026-01-05')
  })

  it('reads UTC or local calendar date', () => {
    const d = new Date(Date.UTC(2026, 0, 1, 0, 30))
    expect(ymdFromDate(d, 'utc')).toBe('2026-01-01')
    expect(todayYmd(d, 'utc')).toBe('2026-01-01')
    expect(todayYmd(d)).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('daysInMonth', () => {
  it('knows leap years', () => {
    expect(daysInMonth(2024, 2)).toBe(29)
    expect(daysInMonth(2023, 2)).toBe(28)
    expect(daysInMonth(2100, 2)).toBe(28)
    expect(daysInMonth(2000, 2)).toBe(29)
    expect(daysInMonth(2026, 12)).toBe(31)
  })
})

describe('addDaysYmd', () => {
  it('crosses month and year boundaries', () => {
    expect(addDaysYmd('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDaysYmd('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDaysYmd('2024-02-28', 1)).toBe('2024-02-29')
    expect(addDaysYmd('2026-01-01', 0)).toBe('2026-01-01')
  })

  it('returns null for invalid input', () => {
    expect(addDaysYmd('nope', 1)).toBeNull()
    expect(addDaysYmd('2026-01-01', 1.5)).toBeNull()
  })
})

describe('addMonthsYmd', () => {
  it('adds calendar months', () => {
    expect(addMonthsYmd('2026-10-01', 6)).toBe('2027-04-01')
    expect(addMonthsYmd('2026-01-15', 11)).toBe('2026-12-15')
    expect(addMonthsYmd('2026-01-15', 12)).toBe('2027-01-15')
  })

  it('clamps to the end of shorter months', () => {
    expect(addMonthsYmd('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonthsYmd('2024-01-31', 1)).toBe('2024-02-29')
    expect(addMonthsYmd('2026-08-31', 6)).toBe('2027-02-28')
    expect(addMonthsYmd('2026-03-31', -1)).toBe('2026-02-28')
  })

  it('handles negative months across years', () => {
    expect(addMonthsYmd('2026-02-10', -3)).toBe('2025-11-10')
    expect(addMonthsYmd('2026-01-01', -12)).toBe('2025-01-01')
    expect(addMonthsYmd('2026-01-01', -13)).toBe('2024-12-01')
  })

  it('returns null for invalid input', () => {
    expect(addMonthsYmd('2026-02-30', 1)).toBeNull()
    expect(addMonthsYmd('2026-02-01', 0.5)).toBeNull()
  })
})

describe('diffDaysYmd / compareYmd / ymdToUtcMs', () => {
  it('counts whole days, signed', () => {
    expect(diffDaysYmd('2026-12-12', '2026-12-12')).toBe(0)
    expect(diffDaysYmd('2026-12-13', '2026-12-12')).toBe(1)
    expect(diffDaysYmd('2026-12-11', '2026-12-12')).toBe(-1)
    expect(diffDaysYmd('2027-01-01', '2026-01-01')).toBe(365)
    expect(diffDaysYmd('2025-01-01', '2024-01-01')).toBe(366)
  })

  it('returns null when a date is invalid', () => {
    expect(diffDaysYmd('x', '2026-12-12')).toBeNull()
    expect(ymdToUtcMs('2026-02-29')).toBeNull()
    expect(ymdToUtcMs('1970-01-02')).toBe(86_400_000)
  })

  it('compares chronologically', () => {
    expect(compareYmd('2026-01-01', '2026-01-02')).toBe(-1)
    expect(compareYmd('2026-01-02', '2026-01-02')).toBe(0)
    expect(compareYmd('2027-01-01', '2026-12-31')).toBe(1)
  })
})
