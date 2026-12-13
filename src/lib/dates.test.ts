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
  normalizeTypedDate,
  nowIso,
  parseTypedDate,
  parseYmd,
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
    expect(formatYmd('2026-03-05', 'en')).toBe('05 Mar 2026')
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

describe('dates (adversarial)', () => {
  it('handles leap years at month ends', () => {
    expect(addMonthsYmd('2028-01-31', 1)).toBe('2028-02-29')
    expect(addMonthsYmd('2028-02-29', 12)).toBe('2029-02-28')
    expect(addMonthsYmd('2028-02-29', 48)).toBe('2032-02-29')
    expect(addMonthsYmd('2026-08-31', -6)).toBe('2026-02-28')
    expect(addMonthsYmd('2026-12-31', 1)).toBe('2027-01-31')
    expect(addMonthsYmd('2026-03-31', 0)).toBe('2026-03-31')
  })

  it('rejects results outside four-digit years and fractional nonsense', () => {
    expect(addMonthsYmd('9999-12-01', 1)).toBeNull()
    expect(addMonthsYmd('2026-01-15', Number.POSITIVE_INFINITY)).toBeNull()
    expect(addMonthsYmd('2026-01-15', 1.9)).toBe('2026-02-15')
  })

  it('rejects impossible and malformed dates', () => {
    for (const bad of ['2026-02-29', '2026-13-01', '2026-00-10', '2026-04-31', '2026-1-01', '26-01-01', '2026-01-01T00:00:00Z', '', ' 2026-01-01']) {
      expect(parseYmd(bad), bad).toBeNull()
    }
    expect(parseYmd('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 })
  })

  it('counts days across a DST-observing year and a leap day regardless of the device zone', () => {
    expect(daysBetweenYmd('2028-02-28', '2028-03-01')).toBe(2)
    expect(daysBetweenYmd('2026-03-28', '2026-03-30')).toBe(2)
    expect(daysBetweenYmd('2026-12-12', '2026-12-12')).toBe(0)
    expect(daysBetweenYmd('2027-01-01', '2026-12-31')).toBe(-1)
    expect(daysBetweenYmd('bad', '2026-12-31')).toBeNull()
  })

  it('todayYmd crosses the date line with the zone offset', () => {
    const now = '2026-12-12T23:30:00.000Z'
    expect(todayYmd(0, now)).toBe('2026-12-12')
    expect(todayYmd(60, now)).toBe('2026-12-13')
    expect(todayYmd(-720, '2026-12-12T11:59:00.000Z')).toBe('2026-12-11')
    expect(todayYmd(840, '2026-12-12T10:00:00.000Z')).toBe('2026-12-13')
  })

  it('formats midnight and noon in 12-hour time', () => {
    expect(formatIsoTime('2026-12-12T00:00:00.000Z', { use24h: false, display: 'utc' })).toBe('12:00 am UTC')
    expect(formatIsoTime('2026-12-12T12:00:00.000Z', { use24h: false, display: 'utc' })).toBe('12:00 pm UTC')
    expect(formatIsoTime('2026-12-12T23:59:59.999Z', { use24h: true, display: 'utc' })).toBe('23:59 UTC')
  })

  it('formats zone time across midnight and with half-hour and negative offsets', () => {
    expect(formatIsoTime('2026-12-12T20:30:00.000Z', { use24h: true, display: 'zone', zoneOffsetMinutes: 330 })).toBe('02:00 +05:30')
    expect(formatIsoTime('2026-12-12T02:00:00.000Z', { use24h: true, display: 'zone', zoneOffsetMinutes: -210 })).toBe('22:30 -03:30')
    expect(formatIsoTime('garbage', { use24h: true, display: 'utc' })).toBe('')
  })

  it('parses the typographic minus and refuses out-of-range offsets', () => {
    expect(parseZoneOffset('UTC−03:30')).toBe(-210)
    expect(parseZoneOffset('−8')).toBe(-480)
    expect(parseZoneOffset('+14:00')).toBe(840)
    expect(parseZoneOffset('+14:01')).toBeNull()
    expect(parseZoneOffset('+05:60')).toBeNull()
    expect(parseZoneOffset('+123')).toBe(83)
    expect(parseZoneOffset('8')).toBeNull()
    expect(parseZoneOffset('UTC+')).toBeNull()
    expect(parseZoneOffset('   ')).toBeNull()
  })

  it('round-trips every quarter-hour offset through format and parse', () => {
    for (let minutes = -720; minutes <= 840; minutes += 15) {
      expect(parseZoneOffset(formatZoneOffset(minutes)), String(minutes)).toBe(minutes)
    }
  })

  it('formats invalid dates as an empty string and unknown locales safely', () => {
    expect(formatYmd('2026-02-30')).toBe('')
    expect(formatYmd('2026-12-12', 'not a locale!!')).toBe('12 Dec 2026')
  })
})

describe('typed date parsing', () => {
  it('accepts year-first forms', () => {
    expect(parseTypedDate('2026-10-01')).toBe('2026-10-01')
    expect(parseTypedDate('20261001')).toBe('2026-10-01')
    expect(parseTypedDate(' 2026/1/9 ')).toBe('2026-01-09')
    expect(parseTypedDate('2026.10.01')).toBe('2026-10-01')
  })

  it('accepts day-first with the four-digit year last (slash or dot)', () => {
    expect(parseTypedDate('01/10/2026')).toBe('2026-10-01')
    expect(parseTypedDate('25.12.2026')).toBe('2026-12-25')
    expect(parseTypedDate('1.2.2027')).toBe('2027-02-01')
    expect(parseTypedDate('29/02/2024')).toBe('2024-02-29')
  })

  it('rejects impossible, mixed-separator and two-digit-year forms', () => {
    expect(parseTypedDate('31/02/2026')).toBeNull()
    expect(parseTypedDate('10/13/2026')).toBeNull()
    expect(parseTypedDate('01/10.2026')).toBeNull()
    expect(parseTypedDate('01/10/26')).toBeNull()
    expect(parseTypedDate('01-10-2026')).toBeNull()
    expect(parseTypedDate('')).toBeNull()
    expect(normalizeTypedDate('  ')).toBe('')
  })

  it('leaves display unchanged', () => {
    expect(formatYmd(parseTypedDate('01/10/2026')!, 'en')).toBe('01 Oct 2026')
  })
})
