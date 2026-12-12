import { describe, expect, it } from 'vitest'
import { activeWindow, daysUntil, expiryStatus, normalizeWindows, statusRank } from './status'

const WINDOWS = { monthsBefore: [6, 3, 1] }
const TODAY = '2026-12-12'

describe('daysUntil', () => {
  it('is signed whole days', () => {
    expect(daysUntil('2026-12-12', TODAY)).toBe(0)
    expect(daysUntil('2026-12-13', TODAY)).toBe(1)
    expect(daysUntil('2026-12-11', TODAY)).toBe(-1)
    expect(daysUntil('2027-12-12', TODAY)).toBe(365)
  })

  it('throws on malformed dates', () => {
    expect(() => daysUntil('soon', TODAY)).toThrow(RangeError)
    expect(() => daysUntil('2026-12-12', '')).toThrow(RangeError)
  })
})

describe('expiryStatus boundaries', () => {
  it('is neutral without an expiry date', () => {
    expect(expiryStatus(null, TODAY, WINDOWS)).toEqual({ kind: 'neutral', daysLeft: null, windowMonths: null })
    expect(expiryStatus(undefined, TODAY, WINDOWS).kind).toBe('neutral')
    expect(expiryStatus('', TODAY, WINDOWS).kind).toBe('neutral')
  })

  it('is neutral (never throws) for unreadable dates', () => {
    expect(expiryStatus('31/12/2026', TODAY, WINDOWS).kind).toBe('neutral')
    expect(expiryStatus('2026-02-30', TODAY, WINDOWS).kind).toBe('neutral')
    expect(expiryStatus('2026-12-31', 'today', WINDOWS).kind).toBe('neutral')
  })

  it('treats the expiry day itself as due with daysLeft 0', () => {
    expect(expiryStatus(TODAY, TODAY, WINDOWS)).toEqual({ kind: 'due', daysLeft: 0, windowMonths: 1 })
  })

  it('treats the day after expiry as overdue with daysLeft -1', () => {
    expect(expiryStatus('2026-12-11', TODAY, WINDOWS)).toEqual({ kind: 'overdue', daysLeft: -1, windowMonths: null })
    expect(expiryStatus('2020-01-01', TODAY, WINDOWS).kind).toBe('overdue')
  })

  it('is ok beyond the largest window and due from the window start', () => {
    // 6 months before 2027-06-12 is 2026-12-12 (today): due.
    expect(expiryStatus('2027-06-12', TODAY, WINDOWS)).toEqual({ kind: 'due', daysLeft: 182, windowMonths: 6 })
    // One day later the window has not started yet: ok.
    expect(expiryStatus('2027-06-13', TODAY, WINDOWS)).toEqual({ kind: 'ok', daysLeft: 183, windowMonths: null })
  })

  it('reports the tightest window entered', () => {
    expect(expiryStatus('2027-01-12', TODAY, WINDOWS).windowMonths).toBe(1) // exactly 1 month
    expect(expiryStatus('2027-01-13', TODAY, WINDOWS).windowMonths).toBe(3) // just outside 1 month
    expect(expiryStatus('2027-03-12', TODAY, WINDOWS).windowMonths).toBe(3)
    expect(expiryStatus('2027-03-13', TODAY, WINDOWS).windowMonths).toBe(6)
  })

  it('clamps window starts at month ends', () => {
    // 6 months before 2027-02-28 → 2026-08-28; the expiry 2026-08-31 minus 6 months → 2026-02-28.
    expect(expiryStatus('2026-08-31', '2026-02-28', WINDOWS).kind).toBe('due')
    expect(expiryStatus('2026-08-31', '2026-02-27', WINDOWS).kind).toBe('ok')
  })

  it('works with unsorted, duplicated or empty windows', () => {
    expect(expiryStatus('2027-01-01', TODAY, { monthsBefore: [1, 6, 1, 3] }).windowMonths).toBe(1)
    expect(expiryStatus('2027-01-01', TODAY, { monthsBefore: [] })).toEqual({ kind: 'ok', daysLeft: 20, windowMonths: null })
    expect(expiryStatus(TODAY, TODAY, { monthsBefore: [] })).toEqual({ kind: 'due', daysLeft: 0, windowMonths: null })
    expect(expiryStatus('2026-12-01', TODAY, { monthsBefore: [] }).kind).toBe('overdue')
  })

  it('ignores nonsense window values', () => {
    expect(normalizeWindows([0, -2, 1.5, Number.NaN, 3, 3, 1])).toEqual([1, 3])
    expect(normalizeWindows(undefined)).toEqual([])
  })
})

describe('activeWindow', () => {
  it('returns null outside every window', () => {
    expect(activeWindow('2030-01-01', TODAY, [6, 3, 1])).toBeNull()
  })
})

describe('statusRank', () => {
  it('orders urgent first', () => {
    expect([statusRank('neutral'), statusRank('ok'), statusRank('overdue'), statusRank('due'), statusRank('info')].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4])
    expect(statusRank('overdue')).toBeLessThan(statusRank('due'))
    expect(statusRank('due')).toBeLessThan(statusRank('ok'))
  })
})
