// @vitest-environment node
import { describe, expect, it } from 'vitest'

import {
  BACKUP_DUE_AFTER_MS,
  MAX_OFFSET_MINUTES,
  activeBlockIndex,
  backupAge,
  backupStatusKind,
  contractSummary,
  displayOffset,
  formatMinute,
  inclusiveDay,
  isInBlock,
  minuteOfDay,
  minutesToNextWatch,
  readClock,
  stepOffset,
} from '../dashboard'
import { attentionRows, chooseLayout } from '../layout'
import { msToNextMinute } from '../useClock'
import { combineProviders, emptyItemsProvider, type DashboardItemsProvider } from '../statusProvider'

const NOW = '2026-12-12T12:00:00.000Z'
const at = (iso: string): number => Date.parse(iso)

describe('contractSummary', () => {
  const contract = { signOnDate: '2026-10-01', plannedSignOffDate: '2027-04-01' }

  it('counts the days left, the length and the progress', () => {
    const s = contractSummary(contract, '2026-12-12')
    expect(s.daysRemaining).toBe(110)
    expect(s.totalDays).toBe(182)
    expect(s.elapsedDays).toBe(72)
    expect(s.progress).toBeCloseTo(72 / 182)
    expect(s.status).toBe('ok')
  })

  it('counts the contract day inclusively, like Me > Sea service (sign-on day is day 1)', () => {
    expect(inclusiveDay('2026-10-01', '2026-10-01')).toBe(1)
    expect(inclusiveDay('2026-10-01', '2026-09-30')).toBeNull()
    expect(inclusiveDay(null, '2026-10-01')).toBeNull()
    expect(contractSummary(contract, '2026-12-12').contractDay).toBe(73)
    expect(contractSummary(contract, '2026-10-01').contractDay).toBe(1)
    expect(contractSummary(contract, '2027-05-01').contractDay).toBe(182)
    expect(contractSummary(contract, '2026-09-20').contractDay).toBeNull()
  })

  it('is due within 30 days and on sign-off day itself (zero days left)', () => {
    expect(contractSummary(contract, '2027-03-02').status).toBe('due')
    const day = contractSummary(contract, '2027-04-01')
    expect(day.daysRemaining).toBe(0)
    expect(day.status).toBe('due')
    expect(day.progress).toBe(1)
  })

  it('goes negative and overdue after the planned sign-off, progress capped at 1', () => {
    const s = contractSummary(contract, '2027-04-04')
    expect(s.daysRemaining).toBe(-3)
    expect(s.status).toBe('overdue')
    expect(s.elapsedDays).toBe(182)
  })

  it('has no countdown without a planned sign-off, and no negative progress before sign-on', () => {
    expect(contractSummary({ signOnDate: '2026-10-01', plannedSignOffDate: null }, '2026-12-12')).toMatchObject({
      daysRemaining: null,
      progress: null,
      status: 'neutral',
    })
    expect(contractSummary(contract, '2026-09-20').elapsedDays).toBe(0)
  })
})

describe('backupAge', () => {
  it('never backed up is overdue', () => {
    expect(backupAge(null, NOW)).toEqual({ kind: 'never' })
    expect(backupStatusKind(backupAge(undefined, NOW))).toBe('overdue')
  })

  it('is ok under 24 h and due from 24 h', () => {
    const justUnder = new Date(at(NOW) - BACKUP_DUE_AFTER_MS + 1000).toISOString()
    const exactly = new Date(at(NOW) - BACKUP_DUE_AFTER_MS).toISOString()
    expect(backupStatusKind(backupAge(justUnder, NOW))).toBe('ok')
    expect(backupStatusKind(backupAge(exactly, NOW))).toBe('due')
    expect(backupStatusKind(backupAge('2026-12-01T00:00:00.000Z', NOW))).toBe('due')
  })

  it('treats a backup "in the future" (clock set back) as due, and garbage as never', () => {
    expect(backupAge('2026-12-13T00:00:00.000Z', NOW).kind).toBe('due')
    expect(backupAge('not a date', NOW).kind).toBe('never')
  })
})

describe('watches', () => {
  const eightToTwelve = [
    { startMin: 480, endMin: 720 },
    { startMin: 1200, endMin: 1440 },
  ]

  it('reads the minute of day at a zone offset, wrapping across midnight', () => {
    expect(minuteOfDay(at('2026-12-12T23:30:00Z'), 0)).toBe(1410)
    expect(minuteOfDay(at('2026-12-12T23:30:00Z'), 60)).toBe(30)
    expect(minuteOfDay(at('2026-12-12T00:30:00Z'), -60)).toBe(1410)
  })

  it('is on watch until midnight and off at 00:00 for a block ending at 24:00', () => {
    expect(activeBlockIndex(eightToTwelve, 1439)).toBe(1)
    expect(activeBlockIndex(eightToTwelve, 0)).toBe(-1)
    expect(activeBlockIndex(eightToTwelve, 719)).toBe(0)
    expect(activeBlockIndex(eightToTwelve, 720)).toBe(-1)
  })

  it('handles a block that runs across midnight', () => {
    const block = { startMin: 22 * 60, endMin: 2 * 60 }
    expect(isInBlock(block, 23 * 60)).toBe(true)
    expect(isInBlock(block, 60)).toBe(true)
    expect(isInBlock(block, 2 * 60)).toBe(false)
    expect(isInBlock(block, 12 * 60)).toBe(false)
  })

  it('finds the next watch, wrapping to tomorrow', () => {
    expect(minutesToNextWatch(eightToTwelve, 13 * 60)).toEqual({ index: 1, minutes: 7 * 60 })
    expect(minutesToNextWatch(eightToTwelve, 1439)).toEqual({ index: 0, minutes: 481 })
    expect(minutesToNextWatch([], 0)).toBeNull()
  })

  it('formats minutes and clocks', () => {
    expect(formatMinute(240)).toBe('04:00')
    expect(formatMinute(1440)).toBe('24:00')
    expect(readClock(at('2026-12-12T14:05:00Z'), 480)).toEqual({ time: '22:05' })
    expect(readClock(at('2026-12-12T00:05:00Z'), 0, false)).toEqual({ time: '12:05', period: 'am' })
  })
})

describe('layout', () => {
  it('is one column on phones and portrait tablets, two from 880 dp of content', () => {
    expect(chooseLayout('compact', 412)).toBe('stack')
    expect(chooseLayout('medium', 712)).toBe('stack')
    expect(chooseLayout('expanded', 827)).toBe('stack')
    expect(chooseLayout('large', 1036)).toBe('split')
    expect(chooseLayout('large', 1729)).toBe('split')
  })

  it('lists 4 action rows on a phone and 6 on a tablet', () => {
    expect(attentionRows('compact')).toBe(4)
    expect(attentionRows('medium')).toBe(6)
    expect(attentionRows('large')).toBe(6)
  })
})

describe('ship time quick change', () => {
  it('steps by 30 min and 1 h within ±14 h and shows the typographic minus', () => {
    expect(stepOffset(480, -30)).toBe(450)
    expect(stepOffset(0, -60)).toBe(-60)
    expect(stepOffset(MAX_OFFSET_MINUTES, 30)).toBeNull()
    expect(stepOffset(-MAX_OFFSET_MINUTES + 30, -30)).toBe(-MAX_OFFSET_MINUTES)
    expect(displayOffset(-210)).toBe('UTC\u221203:30')
    expect(displayOffset(480)).toBe('UTC+08:00')
  })
})

describe('minute clock', () => {
  it('waits until the next minute boundary', () => {
    expect(msToNextMinute(at('2026-12-12T12:00:59.000Z'))).toBe(1000)
    expect(msToNextMinute(at('2026-12-12T12:00:00.000Z'))).toBe(60_000)
  })
})

describe('items providers', () => {
  it('returns nothing in Phase 1 and merges future sources most urgent first', async () => {
    const q = { db: {} as never, today: '2026-12-12', windowMonths: 3 }
    expect(await emptyItemsProvider.overdue(q)).toEqual([])
    const certs: DashboardItemsProvider = {
      overdue: async () => [{ id: 'a', title: 'A', source: 'certificate', daysLeft: -2 }],
      expiringSoon: async () => [{ id: 'b', title: 'B', source: 'certificate', daysLeft: 40 }],
    }
    const tasks: DashboardItemsProvider = {
      overdue: async () => [{ id: 'c', title: 'C', source: 'task', daysLeft: -9 }],
      expiringSoon: async () => [],
    }
    const merged = combineProviders(certs, tasks, emptyItemsProvider)
    expect((await merged.overdue(q)).map((i) => i.id)).toEqual(['c', 'a'])
    expect((await merged.expiringSoon(q)).map((i) => i.id)).toEqual(['b'])
  })
})
