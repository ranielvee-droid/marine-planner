import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LATEST_SCHEMA_VERSION } from '@/data/db/migrations'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { addAttachment } from '@/data/repositories/attachments'
import { addBackupLog, listBackupLog } from '@/data/repositories/backupLog'
import { addErrorLog, listErrorLog } from '@/data/repositories/errorLog'
import { getAllSettings, getSetting, setSetting } from '@/data/repositories/settings'
import { upsertWatchSchedule } from '@/data/repositories/watchSchedules'
import { makeTestDb, seedAssignment, seedPerson, seedShip } from '@/test/utils'
import { sha256Hex } from './crypto'
import { createBackup, dumpTables, encodeCell } from './export'
import { BackupError, DATA_ENTRY, MANIFEST_ENTRY, type Manifest } from './format'
import { RETIRED_TABLES, decodeCell, inspectBackup, prepareInsert, restoreBackup } from './import'

let db: SqlJsDatabase
const NOW = new Date('2026-12-12T15:04:05.000Z')
const device = { id: 'device-a', name: 'Test tablet' }

async function seed(): Promise<void> {
  const person = await seedPerson(db)
  const ship = await seedShip(db, { name: 'MV Alpha' })
  await seedShip(db, { name: 'MV Bravo', imo: '9176187' })
  const assignment = await seedAssignment(db, { personId: person.id, shipId: ship.id })
  await upsertWatchSchedule(db, { assignmentId: assignment.id, pattern: '8-12' })
  await setSetting(db, 'language', 'fil')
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
      'colregs_answer',
      'employer',
      'home_leave_plan',
      'job_order',
      'nav_log',
      'next_of_kin',
      'person',
      'person_profile',
      'rest_day',
      'sea_service_entry',
      'ship',
      'ship_assignment',
      'study_answer',
      'study_exam',
      'study_progress',
      'study_question',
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
    await setSetting(db, 'language', 'en')
    const manifest = await restoreBackup(db, bytes)
    expect(manifest.counts.person).toBe(1)
    expect(await dumpTables(db)).toEqual(before)
    expect(await getSetting(db, 'language')).toBe('fil')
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

describe('restoring a backup made by the Phase 3 build (schema v3) into schema v4', () => {
  const T = '2026-12-10T08:00:00.000Z'
  const attachmentRow = (id: string, ownerTable: string, ownerId: string, kind = 'photo') => ({
    id,
    owner_table: ownerTable,
    owner_id: ownerId,
    kind,
    file_name: 'photo.jpg',
    mime: 'image/jpeg',
    size_bytes: 3,
    sha256: null,
    created_at: T,
  })

  /** This database's backup, rewritten as the Phase 3 build wrote it: v3 tables, ship photos and ship settings. */
  async function v3Backup(): Promise<Uint8Array> {
    const { bytes } = await backup({ readAttachment: async () => new Uint8Array([1, 2, 3]) })
    const edited = await rewrite(
      bytes,
      (d) => {
        d.schemaVersion = 3
        const shipId = String(d.tables.ship?.[0]?.id)
        const base = { ship_id: shipId, created_at: T, updated_at: T }
        d.tables.lsa_item = [{ id: 'lsa1', category: 'lsa', type_key: 'liferaft', custom_type: null, location: 'Boat deck', quantity: 1, serial_number: 'DEMO-1', make_model: null, manufacture_date: null, status_override: 'none', notes: null, ...base }]
        d.tables.lsa_due = [{ id: 'due1', item_id: 'lsa1', kind: 'service', custom_label: null, mode: 'interval', interval_months: 12, last_done_date: '2025-11-01', expiry_date: null, override_next_due: null, position: 0, notes: null, ...base }]
        d.tables.lsa_service_log = [{ id: 'log1', ship_id: shipId, item_id: 'lsa1', due_id: 'due1', kind: 'service', done_date: '2025-11-01', done_by: null, note: null, due_date_before: null, next_due_after: '2026-11-01', created_at: T }]
        d.tables.checklist_template = [{ id: 'tpl1', kind: 'lsa', frequency: 'weekly', title: 'LSA weekly', preset_key: 'lsa_weekly', position: 0, ...base }]
        d.tables.checklist_template_item = [{ id: 'tpli1', template_id: 'tpl1', position: 0, section: null, text: 'Liferafts secure.', linked_type_key: 'liferaft', ...base }]
        d.tables.checklist_record = [{ id: 'rec1', template_id: 'tpl1', template_title: 'LSA weekly', kind: 'lsa', frequency: 'weekly', performed_date: '2026-12-07', performed_time: '09:00', zone_offset_minutes: 0, performed_by: 'Third Officer', notes: null, ...base }]
        d.tables.checklist_record_item = [{ id: 'reci1', record_id: 'rec1', template_item_id: 'tpli1', position: 0, section: null, text: 'Liferafts secure.', result: 'defect', note: 'Painter worn.', ...base }]
        d.tables.defect = [{ id: 'def1', lsa_item_id: 'lsa1', checklist_record_item_id: 'reci1', opened_date: '2026-12-07', description: 'Painter worn.', closed_date: null, closing_note: null, ...base }]
        d.tables.ship_certificate = [{ id: 'sc1', type_key: 'safety_equipment', custom_name: null, number: 'DEMO-SE', issuing_authority: null, issue_date: '2024-03-01', expiry_date: '2029-03-01', no_expiry: 0, survey_mode: 'annual', intermediate_year: null, window_overrides_json: '{}', notes: null, ...base }]
        d.tables.attachment = [
          ...(d.tables.attachment ?? []),
          attachmentRow('att-lsa', 'lsa_item', 'lsa1'),
          attachmentRow('att-line', 'checklist_record_item', 'reci1'),
          attachmentRow('att-defect', 'defect', 'def1'),
          attachmentRow('att-scan', 'ship_certificate', 'sc1', 'front'),
        ]
        d.tables.app_setting = [
          ...(d.tables.app_setting ?? []),
          { key: 'shipAlerts', value_json: '{"equipment":true,"certificates":false,"surveyWindows":true}', updated_at: T },
          { key: 'checklists', value_json: '{"showOnHome":false}', updated_at: T },
          { key: 'draft.checklist.tpl1', value_json: '{"templateId":"tpl1","answers":[]}', updated_at: T },
        ]
      },
      { manifest: (m) => (m.schemaVersion = 3) },
    )
    // The ship photos travel as files too.
    const zip = unzipSync(edited)
    for (const id of ['att-lsa', 'att-line', 'att-defect', 'att-scan']) zip[`attachments/${id}`] = new Uint8Array([4, 5, 6])
    const manifest = JSON.parse(strFromU8(zip[MANIFEST_ENTRY] as Uint8Array)) as Manifest
    manifest.attachments = Object.keys(zip).filter((name) => name.startsWith('attachments/')).length
    return zipSync({ ...zip, [MANIFEST_ENTRY]: strToU8(JSON.stringify(manifest)) })
  }

  it('passes the integrity check and previews only what it will restore', async () => {
    const bytes = await v3Backup()
    const result = await inspectBackup(bytes)
    expect(result.integrity).toEqual({ ok: true, problems: [], details: [] })
    expect(result.preview?.schemaVersion).toBe(3)
    const counts = result.preview?.counts ?? {}
    for (const table of RETIRED_TABLES) expect(counts).not.toHaveProperty(table)
    expect(counts).toMatchObject({ person: 1, ship: 2, attachment: 1 })
  })

  it('restores the person, ships and contracts, and leaves out the ship register, its files and its settings', async () => {
    const bytes = await v3Backup()
    const people = await db.query('SELECT * FROM person')
    const ships = await db.query('SELECT * FROM ship ORDER BY name')
    const contracts = await db.query('SELECT * FROM ship_assignment')
    await db.run('DELETE FROM ship_assignment')
    await db.run('DELETE FROM person')
    const written: string[] = []
    const manifest = await restoreBackup(db, bytes, { writeAttachment: async (id) => void written.push(id) })
    expect(manifest.schemaVersion).toBe(3)
    expect(await db.getUserVersion()).toBe(LATEST_SCHEMA_VERSION)
    expect(await db.query('SELECT * FROM person')).toEqual(people)
    expect(await db.query('SELECT * FROM ship ORDER BY name')).toEqual(ships)
    expect(await db.query('SELECT * FROM ship_assignment')).toEqual(contracts)
    // The dropped tables are not created again, and nothing points at them.
    const tables = (await db.query<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")).map((r) => r.name)
    for (const table of RETIRED_TABLES) expect(tables).not.toContain(table)
    expect(await db.query('SELECT id, owner_table FROM attachment')).toEqual([{ id: 'att1', owner_table: 'person' }])
    expect(written).toEqual(['att1'])
    const keys = (await db.query<{ key: string }>('SELECT key FROM app_setting ORDER BY key')).map((r) => r.key)
    expect(keys).not.toContain('shipAlerts')
    expect(keys).not.toContain('checklists')
    expect(keys.filter((k) => k.startsWith('draft.checklist.'))).toEqual([])
    expect(await getSetting(db, 'language')).toBe('fil')
  })

  it('reads the old ship and theme settings safely if they are still stored', async () => {
    await db.run("INSERT INTO app_setting (key, value_json, updated_at) VALUES ('theme', '\"night\"', ?)", [T])
    await db.run("INSERT INTO app_setting (key, value_json, updated_at) VALUES ('shipAlerts', '{\"equipment\":false}', ?)", [T])
    const settings = await getAllSettings(db)
    expect(settings).not.toHaveProperty('shipAlerts')
    expect(settings).not.toHaveProperty('checklists')
    expect(settings).not.toHaveProperty('theme')
    expect(settings.language).toBe('fil')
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
