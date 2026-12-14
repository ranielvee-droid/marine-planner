import { describe, expect, it } from 'vitest'

import {
  addDaysYmd,
  addMonthsYmd,
  addYearsYmd,
  clampYmd,
  daysInMonth,
  formatYmdDisplay,
  isValidYmd,
  localTodayYmd,
  offsetYmd,
  parseLenientDate,
  parseYmdParts,
  shortMonthNames,
  toYmd,
} from '../dates'
import { inSentence, lastCharacters } from '../mask'

describe('kit dates: Ymd', () => {
  it('parses valid dates and rejects impossible ones', () => {
    expect(parseYmdParts('2027-06-13')).toEqual({ year: 2027, month: 6, day: 13 })
    expect(parseYmdParts('2028-02-29')).not.toBeNull()
    expect(parseYmdParts('2027-02-29')).toBeNull()
    expect(parseYmdParts('2027-13-01')).toBeNull()
    expect(parseYmdParts('2027-6-13')).toBeNull()
    expect(parseYmdParts('')).toBeNull()
    expect(parseYmdParts(null)).toBeNull()
    expect(isValidYmd('2026-12-31')).toBe(true)
    expect(isValidYmd(20261231)).toBe(false)
  })

  it('knows month lengths, including century leap rules', () => {
    expect(daysInMonth(2027, 2)).toBe(28)
    expect(daysInMonth(2028, 2)).toBe(29)
    expect(daysInMonth(1900, 2)).toBe(28)
    expect(daysInMonth(2000, 2)).toBe(29)
    expect(daysInMonth(2027, 4)).toBe(30)
    expect(daysInMonth(2027, 12)).toBe(31)
  })

  it('builds Ymd values, clamping the day to the month', () => {
    expect(toYmd(2027, 2, 31)).toBe('2027-02-28')
    expect(toYmd(2027, 6, 3)).toBe('2027-06-03')
  })

  it('formats as DD Mon YYYY with a zero-padded day, held together by no-break spaces', () => {
    expect(formatYmdDisplay('2027-06-13')).toBe('13\u00A0Jun\u00A02027')
    expect(formatYmdDisplay('2027-06-03')).toBe('03\u00A0Jun\u00A02027')
    // A date never breaks inside (polish review #5); typed entry still reads it back.
    expect(formatYmdDisplay('2027-06-13')).not.toMatch(/ /)
    expect(parseLenientDate(formatYmdDisplay('2027-06-13'))).toBe('2027-06-13')
    expect(formatYmdDisplay('2027-02-30')).toBe('')
    expect(formatYmdDisplay(null)).toBe('')
    expect(shortMonthNames('en')).toHaveLength(12)
    expect(shortMonthNames('en')[8]).toBe('Sep')
  })

  it('adds days, months and years with end-of-month clamping', () => {
    expect(addDaysYmd('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDaysYmd('2027-03-01', -1)).toBe('2027-02-28')
    expect(addMonthsYmd('2027-08-31', 6)).toBe('2028-02-29')
    expect(addMonthsYmd('2027-01-15', -1)).toBe('2026-12-15')
    expect(addYearsYmd('2028-02-29', 1)).toBe('2029-02-28')
    expect(offsetYmd('2026-06-13', { years: 5, days: -1 })).toBe('2031-06-12')
    expect(offsetYmd('2026-06-13', { months: 6 })).toBe('2026-12-13')
  })

  it('clamps into an optional range', () => {
    expect(clampYmd('2027-01-01', '2027-02-01', '2027-03-01')).toBe('2027-02-01')
    expect(clampYmd('2027-04-01', '2027-02-01', '2027-03-01')).toBe('2027-03-01')
    expect(clampYmd('2027-02-15', null, undefined)).toBe('2027-02-15')
  })

  it('reads the device calendar for today', () => {
    expect(localTodayYmd(new Date(2026, 11, 13, 23, 30))).toBe('2026-12-13')
  })
})

describe('kit dates: lenient typed entry', () => {
  it.each([
    '2027-06-13',
    '2027/6/13',
    '2027.06.13',
    '20270613',
    '13/06/2027',
    '13.6.2027',
    '13-06-2027',
    '13 Jun 2027',
    '13 jun 2027',
    '13 June 2027',
    '13-Jun-2027',
    '13Jun2027',
    'Jun 13 2027',
    'June 13, 2027',
    '  13   Jun   2027 ',
  ])('reads %s as 2027-06-13', (text) => {
    expect(parseLenientDate(text)).toBe('2027-06-13')
  })

  it('reads numeric dates day first', () => {
    expect(parseLenientDate('06/07/2027')).toBe('2027-07-06')
  })

  it.each(['', 'tomorrow', '31/02/2027', '13/06/27', '13 Foo 2027', '2027-13-01', '32 Jun 2027'])('rejects %j', (text) => {
    expect(parseLenientDate(text)).toBeNull()
  })
})

describe('mask helpers', () => {
  it('keeps the last letters and digits, ignoring spaces and dashes', () => {
    expect(lastCharacters('0000 1234 5678 6789', 4)).toBe('6789')
    expect(lastCharacters('SMP-4471', 4)).toBe('4471')
    expect(lastCharacters('000', 4)).toBe('')
    expect(lastCharacters('1234', 4)).toBe('')
  })

  it('lower-cases a label inside a sentence but keeps acronyms', () => {
    expect(inSentence('Expiry date')).toBe('expiry date')
    expect(inSentence('COC expiry')).toBe('COC expiry')
    expect(inSentence('X')).toBe('X')
  })
})
