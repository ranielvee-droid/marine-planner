import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LATEST_SCHEMA_VERSION } from '@/data/db/migrations'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { addAttachment } from '@/data/repositories/attachments'
import { addBackupLog, listBackupLog } from '@/data/repositories/backupLog'
import { addErrorLog, listErrorLog } from '@/data/repositories/errorLog'
import { getSetting, setSetting } from '@/data/repositories/settings'
import { upsertWatchSchedule } from '@/data/repositories/watchSchedules'
import { makeTestDb, seedAssignment, seedPerson, seedShip } from '@/test/utils'
import { sha256Hex } from './crypto'
import { createBackup, dumpTables, encodeCell } from './export'
import { BackupError, DATA_ENTRY, MANIFEST_ENTRY, type Manifest } from './format'
import { decodeCell, inspectBackup, prepareInsert, restoreBackup } from './import'

let db: SqlJsDatabase
const NOW = new Date('2026-12-12T15:04:05.000Z')
const device = { id: 'device-a', name: 'Test tablet' }

async function seed(): Promise<void> {
  const person = await seedPerson(db)
  const ship = await seedShip(db, { name: 'MV Alpha' })
  await seedShip(db, { name: 'MV Bravo', imo: '9176187' })
  const assignment = await seedAssignment(db, { personId: person.id, shipId: ship.id })
  await upsertWatchSchedule(db, { assignmentId: assignment.id, pattern: '8-12' })
  await setSetting(db, 'theme', 'night')
  await setSetting(db, 'device', { id: 'device-a', name: 'Test tablet', role: 'main' })
  await addAttachment(db, { id: 'att1', ownerTable: 'person', ownerId: person.id, kind: 'photo', fileName: 'p.jpg', mime: 'image/jpeg', sizeBytes: 3 })
  await addErrorLog(db, { level: 'error', message: 'local only' })
  await addBackupLog(db, { kind: 'manual', fileName: 'old.seabak' })
}

function backup(extra: Partial<Parameters<typeof createBackup>[1]> = {}) {
  return createBackup(db, { kind: 'manual', appVersion: '0.1.0', device, now: () => NOW, ...extra })
}

async function expectBackupError(promise: Promise<unknown>, code: string): Promise<BackupError> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  )
  expect(err).toBeInstanceOf(BackupError)
  expect((err as BackupError).code).toBe(code)
  return err as BackupError
}

/** Rebuilds a zip with a modified data.json (and optionally a fixed-up checksum / manifest). */
async function rewrite(
  bytes: Uint8Array,
  edit: (data: { schemaVersion: number; tables: Record<string, Record<string, unknown>[]> }) => void,
  options: { fixChecksum?: boolean; manifest?: (m: Manifest) => void } = {},
): Promise<Uint8Array> {
  const zip = unzipSync(bytes)
  const data = JSON.parse(strFromU8(zip[DATA_ENTRY] as Uint8Array)) as { schemaVersion: number; tables: Record<string, Record<string, unknown>[]> }
  edit(data)
  const dataBytes = strToU8(JSON.stringify(data))
  const manifest = JSON.parse(strFromU8(zip[MANIFEST_ENTRY] as Uint8Array)) as Manifest
  if (options.fixChecksum !== false) manifest.dataSha256 = await sha256Hex(dataBytes)
  for (const [table, rows] of Object.entries(data.tables)) manifest.counts[table] = rows.length
  options.manifest?.(manifest)
  return zipSync({ ...zip, [DATA_ENTRY]: dataBytes, [MANIFEST_ENTRY]: strToU8(JSON.stringify(manifest)) })
}

beforeEach(async () => {
  db = await makeTestDb()
  await seed()
})
afterEach(async () => {
  await db.close()
})

describe('createBackup', () => {
  it('writes a zip with manifest, data and counts; excludes error_log and backup_log', async () => {
    const result = await backup()
    expect(result.fileName).toBe('seafarer-assistant-backup-20261212-150405.seabak')
    expect(result.encrypted).toBe(false)
    expect(String.fromCharCode(result.bytes[0] ?? 0, result.bytes[1] ?? 0)).toBe('PK')
    const zip = unzipSync(result.bytes)
    expect(Object.keys(zip).sort()).toEqual([DATA_ENTRY, MANIFEST_ENTRY])
    const data = JSON.parse(strFromU8(zip[DATA_ENTRY] as Uint8Array)) as { tables: Record<string, unknown[]> }
    expect(Object.keys(data.tables).sort()).toEqual([
      'app_setting',
      'attachment',
      'bank_account',
      'certificate',
      'checklist_record',
      'checklist_record_item',
      'checklist_template',
      'checklist_template_item',
      'defect',
      'employer',
      'home_leave_plan',
      'lsa_due',
      'lsa_item',
      'lsa_service_log',
      'next_of_kin',
      'person',
      'person_profile',
      'sea_service_entry',
      'ship',
      'ship_assignment',
      'ship_certificate',
      'watch_schedule',
    ])
    expect(result.manifest).toMatchObject({
      format: 'seafarer-assistant-backup',
      formatVersion: 1,
      appVersion: '0.1.0',
      schemaVersion: LATEST_SCHEMA_VERSION,
      createdAt: NOW.toISOString(),
      kind: 'manual',
      device,
      counts: { person: 1, ship: 2, ship_assignment: 1, watch_schedule: 1, attachment: 1 },
      attachments: 0,
    })
    expect(result.manifest.dataSha256).toBe(await sha256Hex(zip[DATA_ENTRY] as Uint8Array))
  })

  it('includes attachment files that can be read and lists the missing ones', async () => {
    await addAttachment(db, { id: 'att2', ownerTable: 'person', ownerId: 'x', kind: 'doc', fileName: 'gone.pdf' })
    const readAttachment = vi.fn(async (ref: { id: string }) => (ref.id === 'att1' ? new Uint8Array([1, 2, 3]) : null))
    const result = await backup({ readAttachment })
    expect(readAttachment).toHaveBeenCalledTimes(2)
    expect(result.manifest.attachments).toBe(1)
    expect(result.missingAttachments).toEqual(['att2'])
    expect(Array.from(unzipSync(result.bytes)['attachments/att1'] ?? [])).toEqual([1, 2, 3])
  })
})

describe('inspectBackup', () => {
  it('previews a backup without touching the database', async () => {
    const { bytes } = await backup()
    const spy = vi.spyOn(db, 'run')
    const result = await inspectBackup(bytes)
    expect(spy).not.toHaveBeenCalled()
    expect(result.integrity).toEqual({ ok: true, problems: [], details: [] })
    expect(result.encrypted).toBe(false)
    expect(result.preview).toMatchObject({
      personName: 'Test Officer',
      ships: ['MV Alpha', 'MV Bravo'],
      createdAt: NOW.toISOString(),
      appVersion: '0.1.0',
      schemaVersion: LATEST_SCHEMA_VERSION,
      deviceName: 'Test tablet',
    })
    expect(result.preview?.counts.ship).toBe(2)
  })

  it('fails integrity when data.json was tampered with', async () => {
    const { bytes } = await backup()
    const tampered = await rewrite(bytes, (d) => {
      ;(d.tables.ship?.[0] as Record<string, unknown>).name = 'MV Forged'
    }, { fixChecksum: false })
    const result = await inspectBackup(tampered)
    expect(result.integrity.ok).toBe(false)
    expect(result.integrity.problems).toContain('checksum-mismatch')
    await expectBackupError(restoreBackup(db, tampered), 'integrity')
  })

  it('reports a missing manifest and a missing data file', async () => {
    const { bytes } = await backup()
    const zip = unzipSync(bytes)
    const noManifest = zipSync({ [DATA_ENTRY]: zip[DATA_ENTRY] as Uint8Array })
    const r1 = await inspectBackup(noManifest)
    expect(r1.manifest).toBeNull()
    expect(r1.preview).toBeNull()
    expect(r1.integrity.problems).toEqual(['manifest-missing'])
    const noData = zipSync({ [MANIFEST_ENTRY]: zip[MANIFEST_ENTRY] as Uint8Array })
    expect((await inspectBackup(noData)).integrity.problems).toContain('data-missing')
  })

  it('reports a row-count mismatch and an invalid manifest', async () => {
    const { bytes } = await backup()
    const fewer = await rewrite(bytes, () => undefined, { manifest: (m) => (m.counts.ship = 5) })
    expect((await inspectBackup(fewer)).integrity.problems).toContain('counts-mismatch')
    const zip = unzipSync(bytes)
    const bad = zipSync({ ...zip, [MANIFEST_ENTRY]: strToU8('{"format":"something-else"}') })
    expect((await inspectBackup(bad)).integrity.problems).toContain('manifest-invalid')
    const notJson = zipSync({ ...zip, [MANIFEST_ENTRY]: strToU8('{oops') })
    expect((await inspectBackup(notJson)).integrity.problems).toContain('manifest-invalid')
  })

  it('throws typed errors for files it cannot open', async () => {
    await expectBackupError(inspectBackup(strToU8('hello world')), 'not-a-backup')
    await expectBackupError(inspectBackup(new Uint8Array([0x50, 0x4b, 1, 2, 3, 4, 5])), 'corrupt')
  })
})

describe('encrypted backups', () => {
  it('round-trips with a password and refuses a wrong or missing one', async () => {
    const { bytes, encrypted } = await backup({ password: 'sea-secret' })
    expect(encrypted).toBe(true)
    expect(new TextDecoder().decode(bytes.subarray(0, 7))).toBe('SEABAK1')
    await expectBackupError(inspectBackup(bytes), 'password-required')
    await expectBackupError(inspectBackup(bytes, 'wrong'), 'wrong-password')
    const inspected = await inspectBackup(bytes, 'sea-secret')
    expect(inspected.encrypted).toBe(true)
    expect(inspected.integrity.ok).toBe(true)

    await db.run('DELETE FROM ship WHERE name = ?', ['MV Bravo'])
    await expectBackupError(restoreBackup(db, bytes, { password: 'nope' }), 'wrong-password')
    expect(await db.query('SELECT * FROM ship')).toHaveLength(1)
    await restoreBackup(db, bytes, { password: 'sea-secret' })
    expect(await db.query('SELECT * FROM ship')).toHaveLength(2)
  })

  it('treats an empty password as no encryption', async () => {
    const { bytes, encrypted } = await backup({ password: '' })
    expect(encrypted).toBe(false)
    expect((await inspectBackup(bytes)).integrity.ok).toBe(true)
  })
})

describe('restoreBackup', () => {
  it('restores exactly the backed-up rows (round trip)', async () => {
    const before = await dumpTables(db)
    const { bytes } = await backup()
    await db.run('DELETE FROM person')
    await seedShip(db, { name: 'MV Extra' })
    await setSetting(db, 'theme', 'day')
    const manifest = await restoreBackup(db, bytes)
    expect(manifest.counts.person).toBe(1)
    expect(await dumpTables(db)).toEqual(before)
    expect(await getSetting(db, 'theme')).toBe('night')
    expect(await db.getUserVersion()).toBe(LATEST_SCHEMA_VERSION)
  })

  it('keeps error_log, backup_log and this device’s identity', async () => {
    const { bytes } = await backup()
    await setSetting(db, 'device', { id: 'device-b', name: 'Phone', role: 'secondary' })
    await restoreBackup(db, bytes)
    expect(await listErrorLog(db)).toHaveLength(1)
    expect((await listBackupLog(db)).map((e) => e.fileName)).toEqual(['old.seabak'])
    expect(await getSetting(db, 'device')).toEqual({ id: 'device-b', name: 'Phone', role: 'secondary' })
  })

  it('restores by column intersection: unknown columns ignored, missing optional columns defaulted', async () => {
    const { bytes } = await backup()
    const edited = await rewrite(bytes, (d) => {
      for (const ship of d.tables.ship ?? []) {
        ship.hull_colour = 'red'
        delete ship.mmsi
      }
      for (const person of d.tables.person ?? []) delete person.rank
    })
    await restoreBackup(db, edited)
    const ships = await db.query<{ name: string; mmsi: string | null }>('SELECT name, mmsi FROM ship ORDER BY name')
    expect(ships).toEqual([
      { name: 'MV Alpha', mmsi: null },
      { name: 'MV Bravo', mmsi: null },
    ])
    const persons = await db.query<{ rank: string }>('SELECT rank FROM person')
    expect(persons).toEqual([{ rank: '' }])
  })

  it('rejects a row missing a required column and leaves the database untouched', async () => {
    const before = await dumpTables(db)
    const { bytes } = await backup()
    const bad = await rewrite(bytes, (d) => {
      delete (d.tables.ship?.[1] as Record<string, unknown>).name
    })
    const beforeReplace = vi.fn(async () => undefined)
    const err = await expectBackupError(restoreBackup(db, bad, { beforeReplace }), 'invalid-row')
    expect(err.message).toMatch(/ship row 2: column "name" is required/)
    expect(await dumpTables(db)).toEqual(before)
  })

  it('rolls back completely when an insert fails midway (foreign key)', async () => {
    const before = await dumpTables(db)
    const { bytes } = await backup()
    const bad = await rewrite(bytes, (d) => {
      ;(d.tables.ship_assignment?.[0] as Record<string, unknown>).person_id = 'no-such-person'
    })
    await expectBackupError(restoreBackup(db, bad), 'restore-failed')
    expect(await dumpTables(db)).toEqual(before)
  })

  it('refuses a backup from a newer schema before doing anything', async () => {
    const { bytes } = await backup()
    const newer = await rewrite(
      bytes,
      (d) => {
        d.schemaVersion = LATEST_SCHEMA_VERSION + 1
      },
      { manifest: (m) => (m.schemaVersion = LATEST_SCHEMA_VERSION + 1) },
    )
    expect((await inspectBackup(newer)).integrity.problems).toContain('newer-schema')
    const beforeReplace = vi.fn(async () => undefined)
    await expectBackupError(restoreBackup(db, newer, { beforeReplace }), 'newer-schema')
    expect(beforeReplace).not.toHaveBeenCalled()
  })

  it('calls beforeReplace before deleting anything', async () => {
    const { bytes } = await backup()
    await seedShip(db, { name: 'MV Later' })
    let shipsSeen = -1
    await restoreBackup(db, bytes, {
      beforeReplace: async () => {
        shipsSeen = (await db.query('SELECT id FROM ship')).length
      },
    })
    expect(shipsSeen).toBe(3)
    expect(await db.query('SELECT id FROM ship')).toHaveLength(2)
  })

  it('does not restore when beforeReplace fails', async () => {
    const { bytes } = await backup()
    await seedShip(db, { name: 'MV Later' })
    await expect(
      restoreBackup(db, bytes, {
        beforeReplace: async () => {
          throw new Error('disk full')
        },
      }),
    ).rejects.toThrow('disk full')
    expect(await db.query('SELECT id FROM ship')).toHaveLength(3)
  })

  it('writes attachment files after the database restore', async () => {
    const { bytes } = await backup({ readAttachment: async () => new Uint8Array([9, 8, 7]) })
    const written: Array<[string, number[]]> = []
    const onWarning = vi.fn()
    await restoreBackup(db, bytes, {
      writeAttachment: async (id, content) => {
        written.push([id, Array.from(content)])
        throw new Error('read-only')
      },
      onWarning,
    })
    expect(written).toEqual([['att1', [9, 8, 7]]])
    expect(onWarning).toHaveBeenCalledOnce()
  })
})

describe('cell encoding', () => {
  it('round-trips BLOBs and booleans, and rejects unstorable values', () => {
    const encoded = encodeCell(new Uint8Array([0, 255, 128]))
    expect(encoded).toEqual({ $b64: 'AP+A' })
    expect(Array.from(decodeCell(encoded) as Uint8Array)).toEqual([0, 255, 128])
    expect(decodeCell(true)).toBe(1)
    expect(decodeCell(null)).toBeNull()
    expect(decodeCell({ nested: 1 })).toBeUndefined()
    expect(decodeCell([1])).toBeUndefined()
    expect(decodeCell(Number.NaN)).toBeUndefined()
  })

  it('prepareInsert lets NULL fall back to a column default and rejects rows with no known columns', () => {
    const columns = [
      { name: 'id', notnull: false, hasDefault: false, autoKey: false },
      { name: 'rank', notnull: true, hasDefault: true, autoKey: false },
    ]
    expect(prepareInsert('person', columns, { id: 'a', rank: null }, 0)).toEqual({ sql: 'INSERT INTO person (id) VALUES (?)', params: ['a'] })
    expect(() => prepareInsert('person', columns, { other: 1 }, 4)).toThrow(/person row 5: no known columns/)
    expect(() => prepareInsert('person', columns, { id: { x: 1 } }, 0)).toThrow(/cannot be stored/)
  })
})
