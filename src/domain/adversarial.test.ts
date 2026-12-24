import { describe, expect, it } from 'vitest'
import { newId, isUuid, uuidFromBytes } from './ids'
import { imoSchema, isValidImo, ISO_DATETIME_PATTERN, watchBlocksSchema } from './schemas'
import { parseSetting, repairSetting } from './settings'
import { expiryStatus } from './status'
import { addMonthsYmd, isValidYmd } from './ymd'

const W = { monthsBefore: [6, 3, 1] }

describe('IMO numbers', () => {
  it('accepts real-format numbers with a matching check digit and rejects every wrong digit', () => {
    expect(isValidImo('9074729')).toBe(true)
    for (let d = 0; d <= 9; d++) if (d !== 9) expect(isValidImo(`907472${d}`)).toBe(false)
  })

  it('rejects wrong lengths, prefixes, spaces and non-ASCII digits', () => {
    for (const bad of ['', '907472', '90747290', 'IMO 9074729', ' 9074729', '9074729 ', '٩٠٧٤٧٢٩', '9O74729']) {
      expect(isValidImo(bad)).toBe(false)
      expect(imoSchema.safeParse(bad).success).toBe(false)
    }
  })
})

describe('status boundaries (calendar edge cases)', () => {
  it('handles leap day expiries and year changes', () => {
    expect(expiryStatus('2028-02-29', '2028-02-29', W)).toMatchObject({ kind: 'due', daysLeft: 0 })
    expect(expiryStatus('2028-02-29', '2028-03-01', W)).toMatchObject({ kind: 'overdue', daysLeft: -1 })
    expect(expiryStatus('2027-01-01', '2026-12-31', W)).toMatchObject({ kind: 'due', daysLeft: 1, windowMonths: 1 })
  })

  it('treats a window start on a month end correctly (31st → 30th/28th clamping)', () => {
    // 1 month before 2027-03-31 is 2027-02-28.
    expect(expiryStatus('2027-03-31', '2027-02-28', { monthsBefore: [1] }).kind).toBe('due')
    expect(expiryStatus('2027-03-31', '2027-02-27', { monthsBefore: [1] }).kind).toBe('ok')
  })

  it('is unaffected by the device time zone (pure calendar math across DST dates)', () => {
    expect(expiryStatus('2027-03-29', '2027-03-27', { monthsBefore: [] })).toMatchObject({ daysLeft: 2 })
    expect(expiryStatus('2026-11-02', '2026-10-31', { monthsBefore: [] })).toMatchObject({ daysLeft: 2 })
  })

  it('rejects dates with years outside four digits or extra text', () => {
    for (const bad of ['02026-01-01', '2026-1-01', '2026-01-01T00:00:00Z', '2026-00-10', '2026-13-01', '0000-02-30']) expect(isValidYmd(bad)).toBe(false)
    expect(addMonthsYmd('2026-12-31', 1.5)).toBeNull()
  })
})

describe('watch blocks', () => {
  it('accepts touching blocks and a block ending at 1440, rejects 1-minute overlaps', () => {
    expect(watchBlocksSchema.safeParse([{ startMin: 0, endMin: 240 }, { startMin: 240, endMin: 480 }]).success).toBe(true)
    expect(watchBlocksSchema.safeParse([{ startMin: 1200, endMin: 1440 }]).success).toBe(true)
    expect(watchBlocksSchema.safeParse([{ startMin: 0, endMin: 241 }, { startMin: 240, endMin: 480 }]).success).toBe(false)
    expect(watchBlocksSchema.safeParse([{ startMin: 1440, endMin: 1441 }]).success).toBe(false)
    expect(watchBlocksSchema.safeParse([{ startMin: 10, endMin: 10 }]).success).toBe(false)
  })
})

describe('settings repair', () => {
  it('keeps valid fields when one field is tampered with', () => {
    const r = repairSetting('security', { appLock: true, meLock: 'yes', biometric: true, autoLockMinutes: -5, dbEncrypted: false })
    expect(r.repaired).toBe(true)
    expect(r.value).toEqual({ appLock: true, meLock: false, biometric: true, autoLockMinutes: 5, dbEncrypted: false })
  })

  it('treats an enormous or deeply nested stored value as invalid without throwing', () => {
    const deep = '['.repeat(5000) + ']'.repeat(5000)
    expect(() => parseSetting('alerts', deep)).not.toThrow()
    expect(parseSetting('language', JSON.stringify('x'.repeat(100_000)))).toBe('en')
  })

  it('refuses date-times that only look ISO', () => {
    expect(ISO_DATETIME_PATTERN.test('2026-12-12T15:04:05.000Z')).toBe(true)
    expect(ISO_DATETIME_PATTERN.test('2026-12-12 15:04:05')).toBe(false)
  })
})

describe('ids', () => {
  it('produces unique RFC 4122 v4 ids, also from a fixed byte pattern', () => {
    const ids = new Set(Array.from({ length: 2000 }, () => newId()))
    expect(ids.size).toBe(2000)
    for (const id of ids) expect(isUuid(id)).toBe(true)
    expect(isUuid(uuidFromBytes(new Uint8Array(16).fill(0xff)))).toBe(true)
    expect(() => uuidFromBytes(new Uint8Array(15))).toThrow(RangeError)
  })
})

describe('backup row validation', () => {
  it('refuses attachment rows whose id could be used as a path', async () => {
    const { attachmentRowSchema } = await import('./schemas')
    const row = { owner_table: 'ship', owner_id: 's', kind: 'doc', file_name: 'f', mime: 'x', size_bytes: null, sha256: null, created_at: 't' }
    expect(attachmentRowSchema.safeParse({ ...row, id: '6f1c2b1e-0f7a-4c8e-9a51-3d2b8e4f0a11' }).success).toBe(true)
    for (const id of ['../x', 'a/b', '..', 'a.b', '']) expect(attachmentRowSchema.safeParse({ ...row, id }).success).toBe(false)
  })
})
