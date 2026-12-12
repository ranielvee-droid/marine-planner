import { describe, expect, it } from 'vitest'

import {
  addMonthsYmd,
  dateToYmd,
  daysBetweenIso,
  daysBetweenYmd,
  formatIsoTime,
  formatYmd,
  formatZoneOffset,
  formatZoneOffsetShort,
  isYmd,
  nowIso,
  parseZoneOffset,
  todayYmd,
  ymdToDate,
} from './dates'

describe('ymd parsing', () => {
  it('accepts real calendar dates only', () => {
    expect(isYmd('2026-12-12')).toBe(true)
    expect(isYmd('2024-02-29')).toBe(true)
    expect(isYmd('2026-02-29')).toBe(false)
    expect(isYmd('2026-02-30')).toBe(false)
    expect(isYmd('2026-13-01')).toBe(false)
    expect(isYmd('2026-1-1')).toBe(false)
    expect(isYmd('12/12/2026')).toBe(false)
    expect(isYmd(20261212)).toBe(false)
  })

  it('converts to midnight UTC and back', () => {
    const date = ymdToDate('2026-12-12')
    expect(date?.toISOString()).toBe('2026-12-12T00:00:00.000Z')
    expect(dateToYmd(new Date('2026-12-12T23:59:59.999Z'))).toBe('2026-12-12')
    expect(ymdToDate('2026-02-30')).toBeNull()
  })

  it('nowIso is an ISO 8601 UTC instant', () => {
    expect(nowIso()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  })
})

describe('todayYmd', () => {
  const instant = '2026-12-12T20:00:00.000Z'

  it('shifts the calendar date by the zone offset', () => {
    expect(todayYmd(0, instant)).toBe('2026-12-12')
    expect(todayYmd(480, instant)).toBe('2026-12-13')
    expect(todayYmd(-300, instant)).toBe('2026-12-12')
    expect(todayYmd(-300, '2026-12-12T03:00:00.000Z')).toBe('2026-12-11')
  })

  it('defaults to UTC now', () => {
    expect(todayYmd()).toBe(dateToYmd(new Date()))
  })
})

describe('addMonthsYmd', () => {
  it('clamps to the end of shorter months', () => {
    expect(addMonthsYmd('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonthsYmd('2024-01-31', 1)).toBe('2024-02-29')
    expect(addMonthsYmd('2026-03-31', -1)).toBe('2026-02-28')
    expect(addMonthsYmd('2026-11-30', 3)).toBe('2027-02-28')
    expect(addMonthsYmd('2026-08-31', 1)).toBe('2026-09-30')
  })

  it('keeps the day when the target month is long enough and crosses years', () => {
    expect(addMonthsYmd('2026-05-31', 12)).toBe('2027-05-31')
    expect(addMonthsYmd('2026-12-12', 9)).toBe('2027-09-12')
    expect(addMonthsYmd('2026-12-12', 0)).toBe('2026-12-12')
    expect(addMonthsYmd('2026-01-15', -13)).toBe('2024-12-15')
  })

  it('returns null for invalid input', () => {
    expect(addMonthsYmd('2026-02-30', 1)).toBeNull()
    expect(addMonthsYmd('2026-01-31', Number.NaN)).toBeNull()
  })
})

describe('daysBetween', () => {
  it('counts calendar days with sign', () => {
    expect(daysBetweenYmd('2026-12-12', '2027-01-01')).toBe(20)
    expect(daysBetweenYmd('2027-01-01', '2026-12-12')).toBe(-20)
    expect(daysBetweenYmd('2026-12-12', '2026-12-12')).toBe(0)
    expect(daysBetweenYmd('2024-02-28', '2024-03-01')).toBe(2)
    expect(daysBetweenYmd('2026-12-12', 'nope')).toBeNull()
  })

  it('floors whole days between instants', () => {
    expect(daysBetweenIso('2026-12-10T23:00:00.000Z', '2026-12-12T10:00:00.000Z')).toBe(1)
    expect(daysBetweenIso('2026-12-12T10:00:00.000Z', '2026-12-10T23:00:00.000Z')).toBe(-2)
    expect(daysBetweenIso('x', '2026-12-10T23:00:00.000Z')).toBeNull()
  })
})

describe('formatYmd', () => {
  it('prints day, short month, year with the month localised', () => {
    expect(formatYmd('2026-12-12', 'en')).toBe('12 Dec 2026')
    expect(formatYmd('2026-03-05', 'en')).toBe('5 Mar 2026')
    expect(formatYmd('2026-12-12', 'fil')).toBe('12 Dis 2026')
    expect(formatYmd('2026-12-12')).toBe('12 Dec 2026')
  })

  it('returns an empty string for invalid dates and survives unknown locales', () => {
    expect(formatYmd('2026-02-30', 'en')).toBe('')
    expect(formatYmd('2026-12-12', 'not-a-locale-!!')).toBe('12 Dec 2026')
  })
})

describe('zone offsets', () => {
  it('formats long and short forms', () => {
    expect(formatZoneOffset(480)).toBe('UTC+08:00')
    expect(formatZoneOffset(-210)).toBe('UTC-03:30')
    expect(formatZoneOffset(0)).toBe('UTC+00:00')
    expect(formatZoneOffset(345)).toBe('UTC+05:45')
    expect(formatZoneOffsetShort(480)).toBe('+08')
    expect(formatZoneOffsetShort(-210)).toBe('-03:30')
    expect(formatZoneOffsetShort(0)).toBe('+00')
  })

  it('parses the forms people type', () => {
    expect(parseZoneOffset('UTC+8')).toBe(480)
    expect(parseZoneOffset('utc+08:00')).toBe(480)
    expect(parseZoneOffset('+08:00')).toBe(480)
    expect(parseZoneOffset('+0800')).toBe(480)
    expect(parseZoneOffset('-3:30')).toBe(-210)
    expect(parseZoneOffset('GMT-10')).toBe(-600)
    expect(parseZoneOffset('UTC + 5')).toBe(300)
    expect(parseZoneOffset('Z')).toBe(0)
    expect(parseZoneOffset('UTC')).toBe(0)
    expect(parseZoneOffset(' +14:00 ')).toBe(840)
  })

  it('rejects impossible or malformed offsets', () => {
    expect(parseZoneOffset('+15')).toBeNull()
    expect(parseZoneOffset('+08:60')).toBeNull()
    expect(parseZoneOffset('+8:5')).toBeNull()
    expect(parseZoneOffset('8')).toBeNull()
    expect(parseZoneOffset('')).toBeNull()
    expect(parseZoneOffset('noon')).toBeNull()
  })

  it('round-trips through format and parse', () => {
    for (const minutes of [-720, -210, 0, 330, 480, 840]) {
      expect(parseZoneOffset(formatZoneOffset(minutes))).toBe(minutes)
    }
  })
})

describe('formatIsoTime', () => {
  const iso = '2026-12-12T14:05:00.000Z'

  it('formats UTC in 24 h and 12 h', () => {
    expect(formatIsoTime(iso, { use24h: true, display: 'utc' })).toBe('14:05 UTC')
    expect(formatIsoTime(iso, { use24h: false, display: 'utc' })).toBe('2:05 pm UTC')
    expect(formatIsoTime('2026-12-12T00:00:00.000Z', { use24h: false, display: 'utc' })).toBe('12:00 am UTC')
    expect(formatIsoTime('2026-12-12T12:00:00.000Z', { use24h: false, display: 'utc' })).toBe('12:00 pm UTC')
    expect(formatIsoTime('2026-12-12T09:07:00.000Z', { use24h: true, display: 'utc' })).toBe('09:07 UTC')
  })

  it('shifts into ship time and appends the short offset', () => {
    expect(formatIsoTime('2026-12-12T06:05:00.000Z', { use24h: false, display: 'zone', zoneOffsetMinutes: 480 })).toBe('2:05 pm +08')
    expect(formatIsoTime(iso, { use24h: true, display: 'zone', zoneOffsetMinutes: 480 })).toBe('22:05 +08')
    expect(formatIsoTime('2026-12-12T01:00:00.000Z', { use24h: true, display: 'zone', zoneOffsetMinutes: -210 })).toBe('21:30 -03:30')
    expect(formatIsoTime(iso, { use24h: true, display: 'zone', zoneOffsetMinutes: 0 })).toBe('14:05 +00')
  })

  it('treats a missing zone offset as UTC and rejects invalid instants', () => {
    expect(formatIsoTime(iso, { use24h: true, display: 'zone' })).toBe('14:05 +00')
    expect(formatIsoTime('garbage', { use24h: true, display: 'utc' })).toBe('')
  })
})
