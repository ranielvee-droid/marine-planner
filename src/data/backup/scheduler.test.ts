import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { addBackupLog, listBackupLog } from '@/data/repositories/backupLog'
import { getSetting, patchSetting, setSetting } from '@/data/repositories/settings'
import { makeTestDb } from '@/test/utils'
import { backupFileName } from './format'
import { type BackupSettings, type SchedulerDeps, acknowledgeReminder, runBackupScheduler, shouldAutoBackup, shouldShowReminder } from './scheduler'
import { MemoryBackupStore } from './storage'

const base: BackupSettings = { autoDaily: true, keep: 7, reminderDays: 7 }
const T0 = '2026-12-12T08:00:00.000Z'

function plusHours(iso: string, hours: number): string {
  return new Date(Date.parse(iso) + hours * 3_600_000).toISOString()
}

describe('shouldAutoBackup', () => {
  it('is due with no previous auto backup', () => {
    expect(shouldAutoBackup(base, T0)).toBe(true)
  })

  it('is due at exactly 24 h, not one millisecond before', () => {
    const s = { ...base, lastAutoAt: T0 }
    expect(shouldAutoBackup(s, plusHours(T0, 23.99))).toBe(false)
    expect(shouldAutoBackup(s, new Date(Date.parse(T0) + 24 * 3_600_000 - 1).toISOString())).toBe(false)
    expect(shouldAutoBackup(s, plusHours(T0, 24))).toBe(true)
    expect(shouldAutoBackup(s, plusHours(T0, 24 * 30))).toBe(true)
  })

  it('crossing midnight alone does not trigger a backup', () => {
    const s = { ...base, lastAutoAt: '2026-12-12T23:50:00.000Z' }
    expect(shouldAutoBackup(s, '2026-12-13T00:10:00.000Z')).toBe(false)
  })

  it('is never due when disabled', () => {
    expect(shouldAutoBackup({ ...base, autoDaily: false }, T0)).toBe(false)
  })

  it('treats a last backup in the future (clock set back) as due', () => {
    expect(shouldAutoBackup({ ...base, lastAutoAt: plusHours(T0, 5) }, T0)).toBe(true)
  })

  it('ignores an invalid clock', () => {
    expect(shouldAutoBackup(base, 'not-a-date')).toBe(false)
  })
})

describe('shouldShowReminder', () => {
  it('has nothing to measure from without lastReminderAt', () => {
    expect(shouldShowReminder(base, T0)).toBe(false)
  })

  it('never shows when reminders are off (reminderDays 0)', () => {
    const s: BackupSettings = { ...base, reminderDays: 0, lastReminderAt: T0 }
    expect(shouldShowReminder(s, plusHours(T0, 24 * 400))).toBe(false)
  })

  it('shows after reminderDays, not before', () => {
    const s = { ...base, lastReminderAt: T0 }
    expect(shouldShowReminder(s, plusHours(T0, 7 * 24 - 1))).toBe(false)
    expect(shouldShowReminder(s, plusHours(T0, 7 * 24))).toBe(true)
    expect(shouldShowReminder({ ...s, reminderDays: 1 }, plusHours(T0, 24))).toBe(true)
  })

  it('shows when the stored time is in the future', () => {
    expect(shouldShowReminder({ ...base, lastReminderAt: plusHours(T0, 1) }, T0)).toBe(true)
  })
})

describe('runBackupScheduler', () => {
  let db: SqlJsDatabase
  let store: MemoryBackupStore
  let now: string
  let createBackup: ReturnType<typeof vi.fn<SchedulerDeps['createBackup']>>

  const deps = (): SchedulerDeps => ({
    db,
    settingsRepo: { get: getSetting, patch: patchSetting },
    store,
    nowIso: () => now,
    createBackup,
    log: (entry) => addBackupLog(db, entry),
  })

  beforeEach(async () => {
    db = await makeTestDb()
    store = new MemoryBackupStore()
    now = T0
    createBackup = vi.fn(async () => ({ bytes: new Uint8Array([1, 2, 3]), fileName: backupFileName(now), encrypted: false }))
  })
  afterEach(async () => {
    await db.close()
  })

  it('creates an auto backup when due, logs it and stores lastAutoAt', async () => {
    const result = await runBackupScheduler(deps())
    expect(result).toMatchObject({ autoBackup: 'created', fileName: backupFileName(T0), pruned: [], showReminder: false })
    expect(store.files.has(backupFileName(T0))).toBe(true)
    const settings = await getSetting(db, 'backup')
    expect(settings.lastAutoAt).toBe(T0)
    expect(settings.lastReminderAt).toBe(T0)
    const log = await listBackupLog(db)
    expect(log).toHaveLength(1)
    expect(log[0]).toMatchObject({ kind: 'auto', ok: true, sizeBytes: 3, fileName: backupFileName(T0) })
  })

  it('does nothing more within 24 h, and backs up again after', async () => {
    await runBackupScheduler(deps())
    now = plusHours(T0, 23)
    expect((await runBackupScheduler(deps())).autoBackup).toBe('not-due')
    now = plusHours(T0, 24)
    expect((await runBackupScheduler(deps())).autoBackup).toBe('created')
    expect(createBackup).toHaveBeenCalledTimes(2)
  })

  it('reports disabled auto backups and still evaluates the reminder', async () => {
    await setSetting(db, 'backup', { ...base, autoDaily: false, lastReminderAt: plusHours(T0, -24 * 8) })
    const result = await runBackupScheduler(deps())
    expect(result).toMatchObject({ autoBackup: 'disabled', showReminder: true })
    expect(createBackup).not.toHaveBeenCalled()
  })

  it('prunes to keep N, newest kept', async () => {
    await setSetting(db, 'backup', { ...base, keep: 3 })
    for (let day = 1; day <= 4; day += 1) await store.save(backupFileName(`2026-12-0${day}T08:00:00Z`), new Uint8Array([day]))
    const result = await runBackupScheduler(deps())
    expect(result.pruned.sort()).toEqual([backupFileName('2026-12-01T08:00:00Z'), backupFileName('2026-12-02T08:00:00Z')])
    expect((await store.list()).map((b) => b.fileName)).toEqual([
      backupFileName(T0),
      backupFileName('2026-12-04T08:00:00Z'),
      backupFileName('2026-12-03T08:00:00Z'),
    ])
  })

  it('logs a failure, keeps lastAutoAt unchanged and does not prune', async () => {
    createBackup.mockRejectedValueOnce(new Error('disk full'))
    const prune = vi.spyOn(store, 'prune')
    const result = await runBackupScheduler(deps())
    expect(result.autoBackup).toBe('failed')
    expect((result.error as Error).message).toBe('disk full')
    expect((await getSetting(db, 'backup')).lastAutoAt).toBeUndefined()
    expect(prune).not.toHaveBeenCalled()
    expect((await listBackupLog(db))[0]).toMatchObject({ kind: 'auto', ok: false, message: 'disk full' })
  })

  it('avoids overwriting a file with the same name', async () => {
    await store.save(backupFileName(T0), new Uint8Array([9]))
    const result = await runBackupScheduler(deps())
    expect(result.fileName).toBe(backupFileName(T0).replace('.seabak', '-2.seabak'))
    expect(Array.from(await store.read(backupFileName(T0)))).toEqual([9])
  })

  it('shares one pass between concurrent calls', async () => {
    const [a, b] = await Promise.all([runBackupScheduler(deps()), runBackupScheduler(deps())])
    expect(a).toBe(b)
    expect(createBackup).toHaveBeenCalledTimes(1)
  })

  it('reports a prune failure without failing the backup', async () => {
    vi.spyOn(store, 'prune').mockRejectedValueOnce(new Error('locked'))
    const result = await runBackupScheduler(deps())
    expect(result.autoBackup).toBe('created')
    expect((result.pruneError as Error).message).toBe('locked')
  })

  it('acknowledgeReminder restarts the reminder clock', async () => {
    await setSetting(db, 'backup', { ...base, lastAutoAt: T0, lastReminderAt: plusHours(T0, -24 * 10) })
    expect((await runBackupScheduler(deps())).showReminder).toBe(true)
    await acknowledgeReminder(db, { get: getSetting, patch: patchSetting }, T0)
    expect((await runBackupScheduler(deps())).showReminder).toBe(false)
  })
})
