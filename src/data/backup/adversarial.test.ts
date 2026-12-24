/**
 * Adversarial tests for backup/restore: tampering, hostile inputs, boundaries, partial failures.
 */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { addAttachment } from '@/data/repositories/attachments'
import { listBackupLog } from '@/data/repositories/backupLog'
import { getSetting, setSetting } from '@/data/repositories/settings'
import { makeTestDb, seedAssignment, seedPerson, seedShip } from '@/test/utils'
import { decryptBytes, encryptBytes, sha256Hex } from './crypto'
import { createBackup } from './export'
import {
  BackupError,
  DATA_ENTRY,
  MANIFEST_ENTRY,
  type Manifest,
  backupFileName,
  compareBackupNamesNewestFirst,
  detectContainer,
  parseBackupFileDate,
  uniqueBackupFileName,
} from './format'
import { inspectBackup, restoreBackup } from './import'
import { createBackupService } from './index'
import { type BackupSettings, type SchedulerSettingsRepo, runBackupScheduler, shouldAutoBackup, shouldShowReminder } from './scheduler'
import { MemoryBackupStore } from './storage'

const FAST = { iterations: 1000 }
const NOW = new Date('2026-12-12T15:04:05.000Z')
const device = { id: 'device-a', name: 'Test tablet' }

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

async function codeOf(promise: Promise<unknown>): Promise<string | null> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  )
  return err instanceof BackupError ? err.code : err === null ? null : `raw:${String(err)}`
}

type Data = { schemaVersion: number; tables: Record<string, Record<string, unknown>[]> }

async function rewrite(bytes: Uint8Array, edit: (data: Data, zip: Record<string, Uint8Array>) => void, manifestEdit?: (m: Manifest) => void): Promise<Uint8Array> {
  const zip = unzipSync(bytes)
  const data = JSON.parse(strFromU8(zip[DATA_ENTRY] as Uint8Array)) as Data
  edit(data, zip)
  const dataBytes = strToU8(JSON.stringify(data))
  const manifest = JSON.parse(strFromU8(zip[MANIFEST_ENTRY] as Uint8Array)) as Manifest
  manifest.dataSha256 = await sha256Hex(dataBytes)
  for (const [table, rows] of Object.entries(data.tables)) if (table in manifest.counts) manifest.counts[table] = rows.length
  manifestEdit?.(manifest)
  return zipSync({ ...zip, [DATA_ENTRY]: dataBytes, [MANIFEST_ENTRY]: strToU8(JSON.stringify(manifest)) })
}

function backup(extra: Partial<Parameters<typeof createBackup>[1]> = {}) {
  return createBackup(db, { kind: 'manual', appVersion: '0.1.0', device, now: () => NOW, ...FAST, ...extra })
}

describe('format boundaries', () => {
  it('names files at month and year ends in UTC, ignoring milliseconds', () => {
    expect(backupFileName('2026-12-31T23:59:59.999Z')).toBe('seafarer-assistant-backup-20261231-235959.seabak')
    expect(backupFileName('2028-02-29T00:00:00.000Z')).toBe('seafarer-assistant-backup-20280229-000000.seabak')
    expect(backupFileName(new Date(Date.UTC(999, 0, 1)))).toBe('seafarer-assistant-backup-09990101-000000.seabak')
  })

  it('rejects impossible dates encoded in a name', () => {
    expect(parseBackupFileDate('seafarer-assistant-backup-20260230-120000.seabak')).toBeNull()
    expect(parseBackupFileDate('seafarer-assistant-backup-20270229-120000.seabak')).toBeNull()
    expect(parseBackupFileDate('seafarer-assistant-backup-20261212-240000.seabak')).toBeNull()
    expect(parseBackupFileDate('seafarer-assistant-backup-20261212-235960.seabak')).toBeNull()
  })

  it('orders same-second collisions by their suffix number, newest first', () => {
    const base = 'seafarer-assistant-backup-20261212-100000'
    const names = [`${base}.seabak`, `${base}-10.seabak`, `${base}-2.seabak`, `${base}-3.seabak`]
    expect([...names].sort(compareBackupNamesNewestFirst)).toEqual([`${base}-10.seabak`, `${base}-3.seabak`, `${base}-2.seabak`, `${base}.seabak`])
  })

  it('prune keeps the newest collision, not the plain name', async () => {
    const store = new MemoryBackupStore()
    const base = 'seafarer-assistant-backup-20261212-100000'
    for (let i = 0; i < 3; i += 1) {
      const name = uniqueBackupFileName(`${base}.seabak`, store.files.keys())
      await store.save(name, new Uint8Array([i]))
    }
    expect(await store.prune(1)).toHaveLength(2)
    expect([...store.files.keys()]).toEqual([`${base}-3.seabak`])
  })

  it('detectContainer: empty, one byte, "PK" without header, near-miss magic', () => {
    expect(detectContainer(new Uint8Array())).toBe('unknown')
    expect(detectContainer(strToU8('P'))).toBe('unknown')
    expect(detectContainer(strToU8('PK'))).toBe('unknown')
    expect(detectContainer(strToU8('SEABAK2xxxxxxx'))).toBe('unknown')
    expect(detectContainer(strToU8('SEABAK1'))).toBe('encrypted')
  })
})

describe('crypto adversarial', () => {
  it('uses a fresh salt and IV each time (same input, different output)', async () => {
    const plain = strToU8('same')
    const a = await encryptBytes(plain, 'pw', FAST)
    const b = await encryptBytes(plain, 'pw', FAST)
    expect(Array.from(a.subarray(7, 35))).not.toEqual(Array.from(b.subarray(7, 35)))
  })

  it('NFC and NFD forms of a unicode password decrypt the same file', async () => {
    const composed = 'Pässwörd-ñ'.normalize('NFC')
    const decomposed = composed.normalize('NFD')
    expect(composed).not.toBe(decomposed)
    const enc = await encryptBytes(strToU8('x'), composed, FAST)
    expect(strFromU8(await decryptBytes(enc, decomposed, FAST))).toBe('x')
  })

  it('a flipped bit in the salt, IV, ciphertext or tag is rejected', async () => {
    const enc = await encryptBytes(strToU8('payload'), 'pw', FAST)
    for (const index of [8, 25, enc.length - 20, enc.length - 1]) {
      const tampered = new Uint8Array(enc)
      tampered[index] = (tampered[index] ?? 0) ^ 1
      expect(await codeOf(decryptBytes(tampered, 'pw', FAST))).toBe('wrong-password')
    }
  })

  it('a header-only file is corrupt, an empty password is refused', async () => {
    const enc = await encryptBytes(strToU8('payload'), 'pw', FAST)
    expect(await codeOf(decryptBytes(enc.subarray(0, 40), 'pw', FAST))).toBe('corrupt')
    expect(await codeOf(decryptBytes(enc, '', FAST))).toBe('password-required')
    expect(await codeOf(encryptBytes(enc, '', FAST))).toBe('password-required')
  })
})

describe('inspect adversarial', () => {
  it('random bytes, an empty file and a zip without entries', async () => {
    expect(await codeOf(inspectBackup(new Uint8Array()))).toBe('not-a-backup')
    expect(await codeOf(inspectBackup(crypto.getRandomValues(new Uint8Array(64))))).toBe('not-a-backup')
    const empty = await inspectBackup(zipSync({}))
    expect(empty.integrity.ok).toBe(false)
    expect(empty.integrity.problems).toEqual(expect.arrayContaining(['manifest-missing', 'data-missing']))
    expect(empty.preview).toBeNull()
  })

  it('a truncated zip is corrupt', async () => {
    await seedPerson(db)
    const { bytes } = await backup()
    expect(await codeOf(inspectBackup(bytes.subarray(0, Math.floor(bytes.length / 2))))).toBe('corrupt')
  })

  it('an encrypted file without a password asks for one; a wrong one is reported', async () => {
    const { bytes } = await backup({ password: 'right' })
    expect(await codeOf(inspectBackup(bytes, undefined, FAST))).toBe('password-required')
    expect(await codeOf(inspectBackup(bytes, '', FAST))).toBe('password-required')
    expect(await codeOf(inspectBackup(bytes, 'wrong', FAST))).toBe('wrong-password')
    expect((await inspectBackup(bytes, 'right', FAST)).integrity.ok).toBe(true)
  })

  it('a manifest that is valid JSON but the wrong shape is flagged, not thrown', async () => {
    const { bytes } = await backup()
    const zip = unzipSync(bytes)
    const bad = zipSync({ ...zip, [MANIFEST_ENTRY]: strToU8(JSON.stringify({ format: 'other' })) })
    const result = await inspectBackup(bad)
    expect(result.integrity.problems).toContain('manifest-invalid')
    expect(result.manifest).toBeNull()
  })

  it('preview handles unicode names and ignores blank ones', async () => {
    await seedPerson(db, { fullName: 'José Dela Cruz 李' })
    await seedShip(db, { name: 'MV Ñandú' })
    const { bytes } = await backup()
    const tampered = await rewrite(bytes, (d) => {
      d.tables.ship?.push({ ...(d.tables.ship?.[0] ?? {}), id: 'blank', name: '   ' })
    })
    const { preview } = await inspectBackup(tampered)
    expect(preview?.personName).toBe('José Dela Cruz 李')
    expect(preview?.ships).toEqual(['MV Ñandú'])
  })
})

describe('restore adversarial', () => {
  it('ignores tables outside the whitelist and hostile column names', async () => {
    const person = await seedPerson(db, { fullName: 'Original' })
    const { bytes } = await backup()
    const tampered = await rewrite(bytes, (d) => {
      d.tables.error_log = [{ id: 1, at: NOW.toISOString(), level: 'error', message: 'injected' }]
      d.tables.sqlite_master = [{ name: 'x' }]
      const row = d.tables.person?.[0]
      if (row) row['full_name) VALUES (1); DROP TABLE ship; --'] = 'evil'
    })
    await restoreBackup(db, tampered)
    expect(await db.query('SELECT message FROM error_log')).toEqual([])
    expect(await db.query<{ id: string }>('SELECT id FROM person')).toEqual([{ id: person.id }])
    expect(await db.query("SELECT name FROM sqlite_master WHERE name = 'ship'")).toHaveLength(1)
  })

  it('a row pointing at a missing parent rolls everything back', async () => {
    const person = await seedPerson(db, { fullName: 'Keep me' })
    const ship = await seedShip(db, { name: 'Keep ship' })
    await seedAssignment(db, { personId: person.id, shipId: ship.id })
    const { bytes } = await backup()
    const tampered = await rewrite(bytes, (d) => {
      const row = d.tables.ship_assignment?.[0]
      if (row) row.person_id = 'no-such-person'
      if (d.tables.person?.[0]) d.tables.person[0].full_name = 'Changed'
    })
    expect(await codeOf(restoreBackup(db, tampered))).toBe('restore-failed')
    expect(await db.query('SELECT full_name FROM person')).toEqual([{ full_name: 'Keep me' }])
    expect(await db.query('SELECT id FROM ship_assignment')).toHaveLength(1)
  })

  it('duplicate primary keys roll back', async () => {
    await seedShip(db, { name: 'Only' })
    const { bytes } = await backup()
    const tampered = await rewrite(bytes, (d) => {
      const row = d.tables.ship?.[0]
      if (row) d.tables.ship?.push({ ...row, name: 'Dup' })
    })
    expect(await codeOf(restoreBackup(db, tampered))).toBe('restore-failed')
    expect(await db.query('SELECT name FROM ship')).toEqual([{ name: 'Only' }])
  })

  it('values that cannot be stored (objects, NaN-like, bad base64) are invalid rows', async () => {
    await seedShip(db, { name: 'S' })
    const { bytes } = await backup()
    for (const value of [{ nested: true }, [1, 2], { $b64: '!!!' }, { $b64: 'AA==', extra: 1 }]) {
      const tampered = await rewrite(bytes, (d) => {
        if (d.tables.ship?.[0]) d.tables.ship[0].flag = value
      })
      expect(await codeOf(restoreBackup(db, tampered))).toBe('invalid-row')
    }
  })

  it('a failing beforeReplace aborts before anything is deleted', async () => {
    await seedShip(db, { name: 'Stay' })
    const { bytes } = await backup()
    await db.run('UPDATE ship SET name = ?', ['Local edit'])
    await expect(
      restoreBackup(db, bytes, {
        beforeReplace: async () => {
          throw new Error('disk full')
        },
      }),
    ).rejects.toThrow('disk full')
    expect(await db.query('SELECT name FROM ship')).toEqual([{ name: 'Local edit' }])
  })

  it('a corrupt or encrypted-without-password file never calls beforeReplace', async () => {
    const beforeReplace = vi.fn(async () => undefined)
    const { bytes } = await backup({ password: 'pw' })
    expect(await codeOf(restoreBackup(db, bytes, { beforeReplace, ...FAST }))).toBe('password-required')
    expect(await codeOf(restoreBackup(db, bytes, { password: 'nope', beforeReplace, ...FAST }))).toBe('wrong-password')
    expect(await codeOf(restoreBackup(db, strToU8('garbage'), { beforeReplace }))).toBe('not-a-backup')
    expect(beforeReplace).not.toHaveBeenCalled()
  })

  it('keeps this device’s device and security settings; drops the backup’s when none exist locally', async () => {
    await setSetting(db, 'device', { id: 'other-phone', name: 'Old phone', role: 'main' })
    await setSetting(db, 'security', { appLock: true, meLock: true, biometric: true, autoLockMinutes: 1, dbEncrypted: true })
    await setSetting(db, 'language', 'fil')
    const { bytes } = await backup()

    await db.run('DELETE FROM app_setting')
    await setSetting(db, 'device', { id: 'this-phone', name: 'New phone', role: 'main' })
    await restoreBackup(db, bytes)
    expect(await getSetting(db, 'language')).toBe('fil')
    expect((await getSetting(db, 'device')).id).toBe('this-phone')
    // No PIN or encrypted database here: the old phone's security flags must not arrive.
    expect(await getSetting(db, 'security')).toMatchObject({ appLock: false, dbEncrypted: false })
    expect(await db.query("SELECT key FROM app_setting WHERE key = 'security'")).toEqual([])
  })

  it('writes only attachment files that belong to a restored attachment row', async () => {
    const person = await seedPerson(db)
    await addAttachment(db, { id: 'att1', ownerTable: 'person', ownerId: person.id, kind: 'photo', fileName: 'p.jpg', mime: 'image/jpeg', sizeBytes: 1 })
    const { bytes } = await backup({ readAttachment: async () => new Uint8Array([7]) })
    const smuggled = await rewrite(
      bytes,
      (_d, zip) => {
        zip['attachments/stray'] = new Uint8Array([9])
        zip['../evil'] = new Uint8Array([1])
        zip['attachments/../../evil'] = new Uint8Array([1])
      },
      (m) => {
        m.attachments = 2 // a consistent manifest, so only the row check can stop the stray file
      },
    )
    expect((await inspectBackup(smuggled)).integrity.ok).toBe(true)
    const written: string[] = []
    await restoreBackup(db, smuggled, {
      writeAttachment: async (id) => {
        written.push(id)
      },
    })
    expect(written).toEqual(['att1'])
  })

  it('round-trips a large BLOB-free dataset and unicode text exactly', async () => {
    const person = await seedPerson(db, { fullName: '😀 Ünïcödé "quotes" \\ back\nslash' })
    for (let i = 0; i < 200; i += 1) await seedShip(db, { name: `Ship ${i} ✓` })
    const before = await db.query('SELECT * FROM ship ORDER BY id')
    const { bytes } = await backup()
    await db.run('DELETE FROM ship')
    await restoreBackup(db, bytes)
    expect(await db.query('SELECT * FROM ship ORDER BY id')).toEqual(before)
    expect(await db.query('SELECT full_name FROM person WHERE id = ?', [person.id])).toEqual([{ full_name: '😀 Ünïcödé "quotes" \\ back\nslash' }])
  })

  it('restoring twice in a row is stable', async () => {
    await seedShip(db, { name: 'Twice' })
    const { bytes } = await backup()
    await restoreBackup(db, bytes)
    await restoreBackup(db, bytes)
    expect(await db.query('SELECT name FROM ship')).toEqual([{ name: 'Twice' }])
  })
})

describe('service adversarial', () => {
  it('a backup_log failure after the file is saved does not fail backupNow', async () => {
    const store = new MemoryBackupStore()
    const service = createBackupService(db, { store, appVersion: () => '1.0.0', now: () => NOW })
    await db.exec('DROP TABLE backup_log')
    const result = await service.backupNow()
    expect(store.files.has(result.saved.fileName)).toBe(true)
  })

  it('logs an encrypted restore as encrypted, and a failed one with ok=false', async () => {
    const store = new MemoryBackupStore()
    const service = createBackupService(db, { store, appVersion: () => '1.0.0', now: () => NOW })
    await seedShip(db, { name: 'S' })
    const { bytes } = await backup({ password: 'pw', iterations: undefined })
    await service.restoreFrom(bytes, { password: 'pw', fileName: 'x.seabak' })
    const restoreRow = (await listBackupLog(db)).find((r) => r.kind === 'restore')
    expect(restoreRow).toMatchObject({ ok: true, encrypted: true })

    await expect(service.restoreFrom(strToU8('junk'))).rejects.toBeInstanceOf(BackupError)
    const failed = (await listBackupLog(db)).filter((r) => r.kind === 'restore' && !r.ok)
    expect(failed).toHaveLength(1)
  }, 30_000)
})

describe('scheduler adversarial', () => {
  const base = { autoDaily: true, keep: 7, reminderDays: 7 }

  it('auto backup boundary: 23:59:59.999 not due, 24:00:00.000 due; garbage clock never due', () => {
    const last = '2026-12-11T12:00:00.000Z'
    expect(shouldAutoBackup({ ...base, lastAutoAt: last }, '2026-12-12T11:59:59.999Z')).toBe(false)
    expect(shouldAutoBackup({ ...base, lastAutoAt: last }, '2026-12-12T12:00:00.000Z')).toBe(true)
    expect(shouldAutoBackup({ ...base, lastAutoAt: last }, 'not a date')).toBe(false)
    expect(shouldAutoBackup({ ...base, lastAutoAt: 'garbage' }, '2026-12-12T12:00:00.000Z')).toBe(true)
  })

  it('reminder boundary across a month end', () => {
    const s = { ...base, lastReminderAt: '2026-11-25T08:00:00.000Z' }
    expect(shouldShowReminder(s, '2026-12-02T07:59:59.999Z')).toBe(false)
    expect(shouldShowReminder(s, '2026-12-02T08:00:00.000Z')).toBe(true)
  })

  function fakeRepo(initial: Record<string, unknown>) {
    let state: BackupSettings = { ...base, ...initial }
    const repo: SchedulerSettingsRepo = {
      get: async () => state,
      patch: async (_db, _key, patch) => {
        state = { ...state, ...patch }
        return state
      },
    }
    return { repo, state: () => state }
  }

  it('a failing log write after a saved backup still records lastAutoAt (no backup storm)', async () => {
    const { repo, state } = fakeRepo({ lastReminderAt: '2026-12-12T00:00:00.000Z' })
    const store = new MemoryBackupStore()
    const deps = {
      db,
      settingsRepo: repo,
      store,
      nowIso: () => '2026-12-12T15:00:00.000Z',
      createBackup: async () => ({ bytes: new Uint8Array([1]), fileName: backupFileName('2026-12-12T15:00:00.000Z'), encrypted: false }),
      log: async () => {
        throw new Error('log table locked')
      },
    }
    const first = await runBackupScheduler(deps)
    expect(first.autoBackup).toBe('created')
    expect(first.logError).toBeInstanceOf(Error)
    expect(state().lastAutoAt).toBe('2026-12-12T15:00:00.000Z')
    expect((await runBackupScheduler(deps)).autoBackup).toBe('not-due')
    expect(store.files.size).toBe(1)
  })

  it('a failing store leaves lastAutoAt alone and reports failed', async () => {
    const { repo, state } = fakeRepo({ lastReminderAt: '2026-12-12T00:00:00.000Z' })
    const store = new MemoryBackupStore()
    vi.spyOn(store, 'save').mockRejectedValue(new BackupError('storage', 'no space'))
    const log = vi.fn(async () => undefined)
    const result = await runBackupScheduler({
      db,
      settingsRepo: repo,
      store,
      nowIso: () => '2026-12-12T15:00:00.000Z',
      createBackup: async () => ({ bytes: new Uint8Array([1]), fileName: backupFileName('2026-12-12T15:00:00.000Z'), encrypted: false }),
      log,
    })
    expect(result.autoBackup).toBe('failed')
    expect(state().lastAutoAt).toBeUndefined()
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ ok: false, message: 'no space' }))
  })
})
