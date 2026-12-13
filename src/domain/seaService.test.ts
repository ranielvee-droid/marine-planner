import { describe, expect, it } from 'vitest'
import * as phase1 from '@/features/me/seaService'
import { seaServiceEntryFormSchema, seaServiceEntryFormSchemaAt } from './schemas'
import { DAYS_PER_MONTH, daysToMonths, mergeSeaService, rankCounts, seaServiceDatesError, seaServiceTotals, serviceSpan } from './seaService'
import type { SeaServiceEntry, Ship, ShipAssignment } from './types'

const TODAY = '2026-12-13'
const COUNTING = ['Third Officer', '3rd Officer', '3/O']

function ship(id: string, extra: Partial<Ship> = {}): Pick<Ship, 'id' | 'name' | 'shipType' | 'flag' | 'imo' | 'grt' | 'kw'> {
  return { id, name: `MV ${id}`, shipType: 'Bulk carrier', flag: 'Example Flag', imo: null, grt: 30000, kw: 9000, ...extra }
}
function contract(id: string, shipId: string, signOnDate: string | null, signOffDate: string | null, extra: Partial<ShipAssignment> = {}) {
  return { id, shipId, rank: 'Third Officer', signOnDate, signOffDate, isCurrent: false, ...extra }
}
function entry(id: string, signOnDate: string | null, signOffDate: string | null, rank = 'Third Officer', extra: Partial<SeaServiceEntry> = {}) {
  return { id, vesselName: `MV ${id}`, vesselType: null, flag: null, company: null, grt: null, kw: null, rank, signOnDate, signOffDate, ...extra }
}

describe('serviceSpan matches the Phase 1 rule exactly', () => {
  const cases: Array<[string | null, string | null]> = [
    ['2026-01-01', '2026-01-01'],
    ['2026-01-31', '2026-02-28'],
    ['2026-01-31', '2026-03-01'],
    ['2024-02-29', '2025-02-28'],
    ['2026-03-10', null],
    ['2026-03-10', '2026-03-09'],
    [null, '2026-01-01'],
    ['2026-02-30', '2026-03-01'],
    ['2020-06-15', '2026-12-13'],
  ]
  it.each(cases)('%s → %s', (on, off) => {
    expect(serviceSpan(on, off, TODAY)).toEqual(phase1.serviceSpan(on, off, TODAY))
  })

  it('counts inclusive days (same day = 1 day)', () => {
    expect(serviceSpan('2026-05-01', '2026-05-01', TODAY)).toEqual({ days: 1, months: 0, remainderDays: 1 })
    expect(serviceSpan('2026-01-01', '2026-12-31', TODAY)).toEqual({ days: 365, months: 12, remainderDays: 0 })
  })
})

describe('mergeSeaService', () => {
  it('merges contracts (with ship GRT/kW) and manual entries, newest first, undated last', () => {
    const records = mergeSeaService(
      [contract('a1', 's1', '2026-10-01', null, { isCurrent: true }), contract('a2', 's2', '2025-01-01', '2025-06-30')],
      [ship('s1', { grt: 32500, kw: 9480 }), ship('s2')],
      [entry('m1', '2023-01-01', '2023-08-31', 'Deck Cadet', { grt: 41000, kw: 21000, company: 'Example Co' }), entry('m2', null, null)],
      TODAY,
    )
    expect(records.map((r) => r.key)).toEqual(['assignment:a1', 'assignment:a2', 'manual:m1', 'manual:m2'])
    expect(records[0]).toMatchObject({ vesselName: 'MV s1', grt: 32500, kw: 9480, isCurrent: true, signOffDate: null, endDate: TODAY, days: 74 })
    expect(records[1]).toMatchObject({ days: 181, endDate: '2025-06-30' })
    expect(records[2]).toMatchObject({ source: 'manual', grt: 41000, company: 'Example Co', days: 243 })
    expect(records[3]).toMatchObject({ days: null, endDate: null })
  })

  it('agrees with the Phase 1 total when nothing overlaps', () => {
    const assignments = [contract('a1', 's1', '2026-10-01', null, { isCurrent: true }), contract('a2', 's1', '2025-01-01', '2025-06-30'), contract('a3', 's1', '2024-01-01', null)]
    const records = mergeSeaService(assignments, [ship('s1')], [], TODAY)
    const totals = seaServiceTotals(records, { targetMonths: null, countingRanks: COUNTING })
    expect(totals.totalDays).toBe(phase1.totalServiceDays(assignments, TODAY))
    // A finished contract without sign-off has no known length (Phase 1 rule).
    expect(totals.undatedKeys).toEqual(['assignment:a3'])
  })
})

describe('seaServiceTotals', () => {
  it('totals by rank, counting ranks toward the target (case and spacing ignored)', () => {
    const records = mergeSeaService(
      [],
      [],
      [entry('c', '2022-01-01', '2022-12-31', 'Deck Cadet'), entry('t1', '2024-01-01', '2024-03-31', 'Third  officer'), entry('t2', '2025-01-01', '2025-01-31', '3/O (relief)')],
      TODAY,
    )
    const totals = seaServiceTotals(records, { targetMonths: 12, countingRanks: COUNTING })
    expect(totals.totalDays).toBe(365 + 91 + 31)
    expect(totals.byRank).toEqual([
      { rank: 'Deck Cadet', days: 365, records: 1, countsTowardTarget: false },
      { rank: 'Third  officer', days: 91, records: 1, countsTowardTarget: true },
      { rank: '3/O (relief)', days: 31, records: 1, countsTowardTarget: true },
    ])
    expect(totals.countingDays).toBe(122)
    expect(totals.target).toMatchObject({ targetMonths: 12, targetDays: 12 * DAYS_PER_MONTH, countedDays: 122, remainingDays: Math.ceil(365.25 - 122), reached: false })
    expect(totals.target?.progress).toBeCloseTo(122 / 365.25)
  })

  it('a null target gives no figure; a reached target reports 0 remaining', () => {
    const records = mergeSeaService([], [], [entry('t', '2024-01-01', '2024-12-31')], TODAY)
    expect(seaServiceTotals(records, { targetMonths: null, countingRanks: COUNTING }).target).toBeNull()
    expect(seaServiceTotals(records, { targetMonths: 6, countingRanks: COUNTING }).target).toMatchObject({ remainingDays: 0, reached: true, progress: 1 })
    expect(seaServiceTotals(records, { targetMonths: 0, countingRanks: COUNTING }).target).toMatchObject({ remainingDays: 0, progress: 1 })
  })

  it('reports overlaps and counts overlapping days once (to the record that started first)', () => {
    const records = mergeSeaService(
      [contract('a', 's1', '2025-01-01', '2025-01-31', { rank: 'Second Officer' })],
      [ship('s1')],
      [entry('m', '2025-01-21', '2025-02-09', 'Third Officer'), entry('inside', '2025-01-05', '2025-01-10', 'Third Officer')],
      TODAY,
    )
    const totals = seaServiceTotals(records, { targetMonths: null, countingRanks: COUNTING })
    expect(totals.overlaps).toEqual([
      { a: 'assignment:a', b: 'manual:inside', from: '2025-01-05', to: '2025-01-10', days: 6 },
      { a: 'assignment:a', b: 'manual:m', from: '2025-01-21', to: '2025-01-31', days: 11 },
    ])
    expect(totals.sumOfRecordDays).toBe(31 + 20 + 6)
    // 1 Jan – 9 Feb, each day once.
    expect(totals.totalDays).toBe(40)
    expect(totals.byRank.find((r) => r.rank === 'Second Officer')?.days).toBe(31)
    expect(totals.byRank.find((r) => r.rank === 'Third Officer')).toMatchObject({ days: 9, records: 2 })
    expect(totals.byRank.reduce((s, r) => s + r.days, 0)).toBe(totals.totalDays)
  })

  it('touching periods (sign-off and next sign-on on consecutive days) do not overlap; same-day handover does', () => {
    const consecutive = mergeSeaService([], [], [entry('x', '2025-01-01', '2025-01-10'), entry('y', '2025-01-11', '2025-01-20')], TODAY)
    expect(seaServiceTotals(consecutive, { targetMonths: null, countingRanks: COUNTING })).toMatchObject({ totalDays: 20, overlaps: [] })
    const sameDay = mergeSeaService([], [], [entry('x', '2025-01-01', '2025-01-10'), entry('y', '2025-01-10', '2025-01-20')], TODAY)
    const totals = seaServiceTotals(sameDay, { targetMonths: null, countingRanks: COUNTING })
    expect(totals.totalDays).toBe(20)
    expect(totals.overlaps).toHaveLength(1)
  })

  it('ignores reversed and undated entries in totals but lists them', () => {
    const records = mergeSeaService([], [], [entry('bad', '2025-02-01', '2025-01-01'), entry('none', null, null), entry('ok', '2025-01-01', '2025-01-01')], TODAY)
    const totals = seaServiceTotals(records, { targetMonths: null, countingRanks: COUNTING })
    expect(totals.totalDays).toBe(1)
    expect(totals.undatedKeys.sort()).toEqual(['manual:bad', 'manual:none'])
  })
})

describe('helpers', () => {
  it('rankCounts matches fragments, never empty strings', () => {
    expect(rankCounts('Junior Third Officer', COUNTING)).toBe(true)
    expect(rankCounts('3RD OFFICER', COUNTING)).toBe(true)
    expect(rankCounts('Second Officer', COUNTING)).toBe(false)
    expect(rankCounts('', COUNTING)).toBe(false)
    expect(rankCounts('Anything', ['', '  '])).toBe(false)
  })

  it('daysToMonths uses 30.4375-day months', () => {
    expect(daysToMonths(365)).toEqual({ months: 11, days: 30 })
    expect(daysToMonths(30)).toEqual({ months: 0, days: 30 })
    expect(daysToMonths(0)).toEqual({ months: 0, days: 0 })
  })
})

describe('no sea service in the future (R2-05)', () => {
  it('caps every period at today; a running contract still counts up to today', () => {
    const records = mergeSeaService(
      [
        contract('run', 's1', '2026-12-01', null, { isCurrent: true }),
        contract('done', 's1', '2026-06-01', '2027-03-31'), // sign-off typed in the future
      ],
      [ship('s1')],
      [entry('m', '2026-11-01', '2027-01-31', 'Deck Cadet')],
      TODAY,
    )
    const byKey = new Map(records.map((r) => [r.key, r]))
    expect(byKey.get('assignment:run')).toMatchObject({ days: 13, endDate: TODAY })
    expect(byKey.get('assignment:done')).toMatchObject({ days: 196, endDate: TODAY, signOffDate: '2027-03-31' })
    expect(byKey.get('manual:m')).toMatchObject({ days: 43, endDate: TODAY })
    expect(records.every((r) => r.endDate === null || r.endDate <= TODAY)).toBe(true)
  })

  it('a period that starts after today is listed with 0 days, not counted and not "unknown length"', () => {
    const records = mergeSeaService(
      [contract('next', 's1', '2027-02-01', '2027-08-01'), contract('old', 's1', '2025-01-01', '2025-01-10')],
      [ship('s1')],
      [entry('typo', '2036-01-01', '2036-02-01'), entry('bad', '2036-02-01', '2036-01-01')],
      TODAY,
    )
    const byKey = new Map(records.map((r) => [r.key, r]))
    expect(byKey.get('assignment:next')).toMatchObject({ days: 0, endDate: null })
    expect(byKey.get('manual:typo')).toMatchObject({ days: 0, endDate: null })
    expect(byKey.get('manual:bad')).toMatchObject({ days: null })
    const totals = seaServiceTotals(records, { targetMonths: 12, countingRanks: COUNTING })
    expect(totals.totalDays).toBe(10)
    expect(totals.undatedKeys).toEqual(['manual:bad'])
    expect(totals.target?.countedDays).toBe(10)
  })

  it('rank totals still add up to the total with capped and overlapping periods', () => {
    const records = mergeSeaService(
      [contract('run', 's1', '2026-10-01', null, { isCurrent: true, rank: 'Third Officer' })],
      [ship('s1')],
      [
        entry('m1', '2026-09-01', '2027-05-01', 'Deck Cadet'), // overlaps the contract and runs past today
        entry('m2', '2026-12-10', '2027-01-10', '3/O'),
        entry('m3', '2027-01-01', '2027-02-01', 'Bosun'),
        entry('m4', '2024-01-01', '2024-03-31', 'Deck Cadet'),
      ],
      TODAY,
    )
    const totals = seaServiceTotals(records, { targetMonths: null, countingRanks: COUNTING })
    expect(totals.byRank.reduce((sum, r) => sum + r.days, 0)).toBe(totals.totalDays)
    // 2024-01-01..03-31 (91) + 2026-09-01..12-13 (104): nothing after today.
    expect(totals.totalDays).toBe(91 + 104)
    expect(totals.overlaps.every((o) => o.to <= TODAY)).toBe(true)
  })

  it('the form rejects a sign-off after today and a sign-on after the sign-off', () => {
    const ok = { vesselName: 'MV Sample', rank: 'Deck Cadet', signOnDate: '2026-01-01', signOffDate: TODAY }
    const schema = seaServiceEntryFormSchemaAt(TODAY)
    expect(schema.safeParse(ok).success).toBe(true)
    const future = schema.safeParse({ ...ok, signOffDate: '2026-12-14' })
    expect(future.success).toBe(false)
    expect(future.error?.issues[0]?.path).toEqual(['signOffDate'])
    expect(schema.safeParse({ ...ok, signOnDate: '2026-12-14', signOffDate: '2026-12-13' }).success).toBe(false)
    expect(seaServiceEntryFormSchema.safeParse({ ...ok, signOffDate: '2026-12-14' }).success).toBe(true)
    expect(seaServiceDatesError('2026-01-01', TODAY, TODAY)).toBeNull()
    expect(seaServiceDatesError('2026-01-01', '2026-12-14', TODAY)).toBe('future')
    expect(seaServiceDatesError('2026-02-01', '2026-01-01', TODAY)).toBe('reversed')
    expect(seaServiceDatesError(null, null, TODAY)).toBeNull()
  })
})
