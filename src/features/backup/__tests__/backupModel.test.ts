import { describe, expect, it } from 'vitest'

import {
  deriveBackupStatus,
  formatDateTime,
  formatSize,
  newestBackupAt,
  passwordProblem,
  passwordStrength,
  REMINDER_OFF_DAYS,
  reminderChoice,
  reminderDaysFromChoice,
  storageLocationKey,
} from '../backupModel'

const NOW = '2026-12-12T12:00:00.000Z'

describe('deriveBackupStatus', () => {
  it('is overdue with "No backup yet" when there is no backup', () => {
    expect(deriveBackupStatus(null, NOW)).toEqual({ freshness: 'none', kind: 'overdue', daysAgo: null, labelKey: 'status.chip.none' })
    expect(deriveBackupStatus('not a date', NOW).freshness).toBe('none')
  })

  it('is OK for a backup made today or yesterday', () => {
    expect(deriveBackupStatus('2026-12-12T08:00:00.000Z', NOW)).toMatchObject({ kind: 'ok', daysAgo: 0 })
    expect(deriveBackupStatus('2026-12-11T00:00:00.000Z', NOW)).toMatchObject({ kind: 'ok', daysAgo: 1 })
  })

  it('is due from 2 days and overdue from 7 days', () => {
    expect(deriveBackupStatus('2026-12-10T11:59:59.000Z', NOW)).toMatchObject({ kind: 'due', daysAgo: 2, labelKey: 'status.chip.due' })
    expect(deriveBackupStatus('2026-12-05T12:00:01.000Z', NOW)).toMatchObject({ kind: 'due', daysAgo: 6 })
    expect(deriveBackupStatus('2026-12-05T12:00:00.000Z', NOW)).toMatchObject({ kind: 'overdue', daysAgo: 7, labelKey: 'status.chip.overdue' })
  })

  it('treats a backup dated in the future (clock set back) as today', () => {
    expect(deriveBackupStatus('2026-12-20T00:00:00.000Z', NOW)).toMatchObject({ kind: 'ok', daysAgo: 0 })
  })

  it('finds the newest backup in any order', () => {
    expect(newestBackupAt([{ createdAt: '2026-12-01T00:00:00.000Z' }, { createdAt: '2026-12-03T00:00:00.000Z' }, { createdAt: 'x' }])).toBe('2026-12-03T00:00:00.000Z')
    expect(newestBackupAt([])).toBeNull()
  })
})

describe('display helpers', () => {
  it('names the storage location per platform', () => {
    expect(storageLocationKey('android')).toBe('status.location.android')
    expect(storageLocationKey('web')).toBe('status.location.web')
  })

  it('formats sizes in B, kB and MB', () => {
    expect(formatSize(512)).toBe('512 B')
    expect(formatSize(12_700)).toBe('12.4 kB')
    expect(formatSize(3 * 1024 * 1024)).toBe('3.0 MB')
    expect(formatSize(null)).toBe('')
  })

  it('prints date and time in UTC or ship time, the date following the zone', () => {
    const iso = '2026-12-12T23:30:00.000Z'
    expect(formatDateTime(iso, { display: 'utc', zoneOffsetMinutes: 480, use24h: true })).toBe('12 Dec 2026, 23:30 UTC')
    expect(formatDateTime(iso, { display: 'zone', zoneOffsetMinutes: 480, use24h: true })).toBe('13 Dec 2026, 07:30 +08')
    expect(formatDateTime('nope', { display: 'utc', zoneOffsetMinutes: 0, use24h: true })).toBe('')
  })
})

describe('password advice and validation', () => {
  it('grades strength by length and variety', () => {
    expect(passwordStrength('')).toBe('empty')
    expect(passwordStrength('abc123')).toBe('weak')
    expect(passwordStrength('aaaaaaaaaaaa')).toBe('weak')
    expect(passwordStrength('harbour pilot')).toBe('fair')
    expect(passwordStrength('Harbour-pilot-7')).toBe('strong')
  })

  it('allows no password, rejects short or mismatched pairs', () => {
    expect(passwordProblem('', '')).toBeNull()
    expect(passwordProblem('abc', 'abc')).toBe('tooShort')
    expect(passwordProblem('abcdefgh', 'abcdefgx')).toBe('mismatch')
    expect(passwordProblem('abcdefgh', 'abcdefgh')).toBeNull()
  })
})

describe('reminder choices', () => {
  it('maps "off" to 0 and back; the legacy 365 still reads as off', () => {
    expect(reminderDaysFromChoice('off')).toBe(REMINDER_OFF_DAYS)
    expect(REMINDER_OFF_DAYS).toBe(0)
    expect(reminderChoice(REMINDER_OFF_DAYS)).toBe('off')
    expect(reminderChoice(365)).toBe('off')
    expect(reminderChoice(7)).toBe('7')
    expect(reminderDaysFromChoice('14')).toBe(14)
    expect(reminderDaysFromChoice('garbage')).toBe(7)
  })
})
