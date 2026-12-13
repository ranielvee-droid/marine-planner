import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { listBackupLog } from '@/data/repositories/backupLog'
import { getSetting, setSetting } from '@/data/repositories/settings'
import { makeTestDb, seedPerson, seedShip } from '@/test/utils'
import { type BackupService, createBackupService, pickWithInput } from './index'
import { MemoryBackupStore } from './storage'

let db: SqlJsDatabase
let store: MemoryBackupStore
let service: BackupService
let clock: Date

beforeEach(async () => {
  db = await makeTestDb()
  store = new MemoryBackupStore()
  clock = new Date('2026-12-12T10:00:00.000Z')
  service = createBackupService(db, { store, appVersion: () => '9.9.9', now: () => clock })
  await seedPerson(db, { fullName: 'Synthetic Officer' })
  await seedShip(db, { name: 'MV One' })
})
afterEach(async () => {
  await db.close()
})

describe('BackupService', () => {
  it('backupNow saves, logs and gives this device an id', async () => {
    const result = await service.backupNow()
    expect(result.saved.fileName).toBe('seafarer-assistant-backup-20261212-100000.seabak')
    expect(result.manifest.appVersion).toBe('9.9.9')
    expect(result.manifest.device.id).toBe((await getSetting(db, 'device')).id)
    expect(result.manifest.device.id).not.toBe('')
    expect((await service.listBackups()).map((b) => b.fileName)).toEqual([result.saved.fileName])
    expect((await listBackupLog(db))[0]).toMatchObject({ kind: 'manual', ok: true, encrypted: false })
  })

  it('backupNow prunes to backup.keep', async () => {
    await setSetting(db, 'backup', { autoDaily: true, keep: 2, reminderDays: 7 })
    for (let i = 0; i < 3; i += 1) {
      clock = new Date(Date.UTC(2026, 11, 12, 10, i))
      await service.backupNow()
    }
    expect((await service.listBackups()).map((b) => b.fileName)).toEqual([
      'seafarer-assistant-backup-20261212-100200.seabak',
      'seafarer-assistant-backup-20261212-100100.seabak',
    ])
  })

  it('restoreFrom writes a pre-restore backup first, then restores and logs', async () => {
    const { saved } = await service.backupNow({ password: 'pw' })
    const bytes = await service.readBackup(saved.fileName)
    await seedShip(db, { name: 'MV Two' })
    clock = new Date('2026-12-12T11:00:00.000Z')

    const inspected = await service.inspect(bytes, 'pw')
    expect(inspected.preview?.ships).toEqual(['MV One'])

    await service.restoreFrom(bytes, { password: 'pw', fileName: saved.fileName })
    expect((await db.query<{ name: string }>('SELECT name FROM ship')).map((r) => r.name)).toEqual(['MV One'])

    const names = (await service.listBackups()).map((b) => b.fileName)
    expect(names).toContain('seafarer-assistant-backup-20261212-110000.seabak')
    const preRestore = await service.readBackup('seafarer-assistant-backup-20261212-110000.seabak')
    // Restoring an encrypted backup: the safety copy is encrypted with the same password.
    await expect(service.inspect(preRestore)).rejects.toMatchObject({ code: 'password-required' })
    const safety = await service.inspect(preRestore, 'pw')
    expect(safety.encrypted).toBe(true)
    expect(safety.preview?.ships.sort()).toEqual(['MV One', 'MV Two'])
    expect((await listBackupLog(db)).find((e) => e.kind === 'pre-restore')).toMatchObject({ encrypted: true })

    const kinds = (await listBackupLog(db)).map((e) => `${e.kind}:${e.ok}`)
    expect(kinds).toEqual(['restore:true', 'pre-restore:true', 'manual:true'])
  })

  it('restoring a plain backup writes a plain safety copy (no password to reuse)', async () => {
    const { saved } = await service.backupNow()
    const bytes = await service.readBackup(saved.fileName)
    clock = new Date('2026-12-12T11:00:00.000Z')
    // A password typed by mistake for a plain file is not applied to the safety copy.
    await service.restoreFrom(bytes, { password: 'stray', fileName: saved.fileName })
    const preRestore = await service.readBackup('seafarer-assistant-backup-20261212-110000.seabak')
    expect((await service.inspect(preRestore)).encrypted).toBe(false)
  })

  it('logs a failed restore and leaves data in place', async () => {
    const { saved } = await service.backupNow({ password: 'pw' })
    const bytes = await service.readBackup(saved.fileName)
    await expect(service.restoreFrom(bytes, { password: 'wrong' })).rejects.toMatchObject({ code: 'wrong-password' })
    expect((await listBackupLog(db))[0]).toMatchObject({ kind: 'restore', ok: false })
    expect(await db.query('SELECT id FROM ship')).toHaveLength(1)
  })

  it('deleteBackup removes a stored file', async () => {
    const { saved } = await service.backupNow()
    await service.deleteBackup(saved.fileName)
    expect(await service.listBackups()).toEqual([])
  })

  it('runScheduler creates the daily auto backup through the service', async () => {
    const result = await service.runScheduler()
    expect(result.autoBackup).toBe('created')
    expect((await getSetting(db, 'backup')).lastAutoAt).toBe(clock.toISOString())
    expect((await service.runScheduler()).autoBackup).toBe('not-due')
  })

  it('importFromFile uses the injected picker', async () => {
    const picked = { fileName: 'x.seabak', bytes: new Uint8Array([1]) }
    const svc = createBackupService(db, { store, pickFile: vi.fn(async () => picked) })
    expect(await svc.importFromFile()).toBe(picked)
  })
})

describe('pickWithInput (web)', () => {
  it('resolves the chosen file’s bytes', async () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) {
      const file = new File([new Uint8Array([7, 8])], 'b.seabak')
      Object.defineProperty(this, 'files', { value: [file] })
      this.dispatchEvent(new Event('change'))
    })
    const result = await pickWithInput()
    expect(result?.fileName).toBe('b.seabak')
    expect(Array.from(result?.bytes ?? [])).toEqual([7, 8])
    expect(document.querySelector('input[type=file]')).toBeNull()
    click.mockRestore()
  })

  it('resolves null when the dialog is cancelled', async () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) {
      this.dispatchEvent(new Event('cancel'))
    })
    expect(await pickWithInput()).toBeNull()
    click.mockRestore()
  })
})
