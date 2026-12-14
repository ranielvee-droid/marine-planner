import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { AppError, DatabaseError } from '@/domain/errors'
import { type SqlJsDatabase, createSqlJsDatabase, loadNodeWasmBinary } from '../sqljs'
import { TABLES } from '../tables'
import { LATEST_SCHEMA_VERSION, MIGRATIONS, type Migration, migrate, validateMigrations } from './index'

let wasm: Uint8Array
const open: SqlJsDatabase[] = []

async function freshDb(): Promise<SqlJsDatabase> {
  const db = await createSqlJsDatabase({ wasmBinary: wasm })
  await db.exec('PRAGMA foreign_keys = ON')
  open.push(db)
  return db
}

async function tableNames(db: SqlJsDatabase): Promise<string[]> {
  const rows = await db.query<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
  return rows.map((r) => r.name)
}

/** A hypothetical next migration, to test the upgrade path on top of the shipped ones. */
const NEXT = MIGRATIONS.length + 1
const vNext: Migration = {
  version: NEXT,
  name: 'add_study_note',
  async up(tx) {
    await tx.exec('CREATE TABLE study_note (id TEXT PRIMARY KEY, person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)')
  },
}
const V3_INDEXES = [
  'idx_checklist_record_item_record',
  'idx_checklist_record_item_ship',
  'idx_checklist_record_item_template_item',
  'idx_checklist_record_ship',
  'idx_checklist_record_template',
  'idx_checklist_template_item_ship',
  'idx_checklist_template_item_template',
  'idx_checklist_template_ship',
  'idx_defect_lsa_item',
  'idx_defect_record_item',
  'idx_defect_ship',
  'idx_lsa_due_item',
  'idx_lsa_due_ship',
  'idx_lsa_item_ship',
  'idx_lsa_log_due',
  'idx_lsa_log_item',
  'idx_lsa_log_ship',
  'idx_ship_certificate_ship',
]
const V2_INDEXES = [
  'idx_bank_account_person',
  'idx_certificate_person',
  'idx_certificate_superseded',
  'idx_employer_person',
  'idx_home_leave_person',
  'idx_next_of_kin_person',
  'idx_sea_service_person',
]

beforeAll(async () => {
  wasm = await loadNodeWasmBinary()
})

afterEach(async () => {
  for (const db of open.splice(0)) await db.close()
})

describe('migrate', () => {
  it('brings a fresh database to the latest version with the §4.3 schema', async () => {
    const db = await freshDb()
    const result = await migrate(db)
    expect(LATEST_SCHEMA_VERSION).toBe(3)
    expect(result).toEqual({ from: 0, to: 3, applied: ['1_initial', '2_me_register', '3_ship_register'] })
    expect(await db.getUserVersion()).toBe(LATEST_SCHEMA_VERSION)
    expect(await tableNames(db)).toEqual([...TABLES].sort())
    const indexes = await db.query<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%' ORDER BY name")
    expect(indexes.map((i) => i.name)).toEqual(['idx_assignment_current', 'idx_assignment_person', 'idx_attachment_owner', ...V2_INDEXES, ...V3_INDEXES].sort())
  })

  it('is a no-op when run again', async () => {
    const db = await freshDb()
    await migrate(db)
    const again = await migrate(db)
    expect(again).toEqual({ from: 3, to: 3, applied: [] })
    expect(await db.getUserVersion()).toBe(3)
  })

  it('upgrades a v1 database with data to the latest without losing anything', async () => {
    const db = await freshDb()
    await migrate(db, MIGRATIONS.slice(0, 1))
    expect(await db.getUserVersion()).toBe(1)
    await db.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p1', 'Keep Me', 'Third Officer', 't', 't')")
    await db.run("INSERT INTO ship (id, name, created_at, updated_at) VALUES ('s1', 'MV Old', 't', 't')")
    await db.run("INSERT INTO ship_assignment (id, person_id, ship_id, rank, created_at, updated_at) VALUES ('a1', 'p1', 's1', 'Third Officer', 't', 't')")
    const result = await migrate(db)
    expect(result).toEqual({ from: 1, to: 3, applied: ['2_me_register', '3_ship_register'] })
    expect(await db.query('SELECT full_name, rank FROM person')).toEqual([{ full_name: 'Keep Me', rank: 'Third Officer' }])
    // Ships gained GRT and kW (empty for existing rows).
    expect(await db.query('SELECT name, grt, kw FROM ship')).toEqual([{ name: 'MV Old', grt: null, kw: null }])
    expect(await db.query('SELECT id FROM ship_assignment')).toEqual([{ id: 'a1' }])
    for (const table of ['person_profile', 'next_of_kin', 'employer', 'bank_account', 'certificate', 'sea_service_entry', 'home_leave_plan']) {
      expect(await db.query(`SELECT COUNT(*) AS n FROM ${table}`)).toEqual([{ n: 0 }])
    }
  })

  it('v2 cascades: deleting a person removes their Me rows; a renewed certificate link is cleared', async () => {
    const db = await freshDb()
    await migrate(db)
    await db.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p1', 'X', '', 't', 't')")
    await db.run("INSERT INTO certificate (id, person_id, created_at, updated_at) VALUES ('new', 'p1', 't', 't')")
    await db.run("INSERT INTO certificate (id, person_id, superseded_by_id, created_at, updated_at) VALUES ('old', 'p1', 'new', 't', 't')")
    await db.run("INSERT INTO next_of_kin (id, person_id, created_at, updated_at) VALUES ('k', 'p1', 't', 't')")
    await db.run("DELETE FROM certificate WHERE id = 'new'")
    expect(await db.query("SELECT superseded_by_id FROM certificate WHERE id = 'old'")).toEqual([{ superseded_by_id: null }])
    await db.run("DELETE FROM person WHERE id = 'p1'")
    expect(await db.query('SELECT COUNT(*) AS n FROM certificate')).toEqual([{ n: 0 }])
    expect(await db.query('SELECT COUNT(*) AS n FROM next_of_kin')).toEqual([{ n: 0 }])
  })

  it('v2: the renewal link is checked at commit, so rows may arrive old-before-new in one transaction', async () => {
    const db = await freshDb()
    await migrate(db)
    await db.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p1', 'X', '', 't', 't')")
    await db.transaction(async (tx) => {
      await tx.run("INSERT INTO certificate (id, person_id, superseded_by_id, created_at, updated_at) VALUES ('old', 'p1', 'new', 't', 't')")
      await tx.run("INSERT INTO certificate (id, person_id, created_at, updated_at) VALUES ('new', 'p1', 't', 't')")
    })
    expect(await db.query('SELECT COUNT(*) AS n FROM certificate')).toEqual([{ n: 2 }])
    // A dangling link still fails at commit.
    await expect(
      db.transaction(async (tx) => {
        await tx.run("INSERT INTO certificate (id, person_id, superseded_by_id, created_at, updated_at) VALUES ('x', 'p1', 'nowhere', 't', 't')")
      }),
    ).rejects.toThrow()
    expect(await db.query("SELECT id FROM certificate WHERE id = 'x'")).toEqual([])
  })

  it('upgrades a v2 database with data to v3; ship records cascade with their ship', async () => {
    const db = await freshDb()
    await migrate(db, MIGRATIONS.slice(0, 2))
    await db.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p1', 'Keep Me', '', 't', 't')")
    await db.run("INSERT INTO ship (id, name, created_at, updated_at) VALUES ('s1', 'MV Old', 't', 't')")
    await db.run("INSERT INTO certificate (id, person_id, created_at, updated_at) VALUES ('c1', 'p1', 't', 't')")
    expect(await migrate(db)).toEqual({ from: 2, to: 3, applied: ['3_ship_register'] })
    expect(await db.query('SELECT id FROM certificate')).toEqual([{ id: 'c1' }])
    await db.run("INSERT INTO lsa_item (id, ship_id, created_at, updated_at) VALUES ('i1', 's1', 't', 't')")
    await db.run("INSERT INTO lsa_due (id, ship_id, item_id, kind, created_at, updated_at) VALUES ('d1', 's1', 'i1', 'service', 't', 't')")
    await db.run("INSERT INTO ship_certificate (id, ship_id, created_at, updated_at) VALUES ('sc1', 's1', 't', 't')")
    await db.run("INSERT INTO defect (id, ship_id, lsa_item_id, opened_date, created_at, updated_at) VALUES ('f1', 's1', 'i1', '2026-12-01', 't', 't')")
    expect(await db.query("SELECT window_overrides_json, survey_mode, no_expiry FROM ship_certificate")).toEqual([{ window_overrides_json: '{}', survey_mode: 'none', no_expiry: 0 }])
    await db.run("DELETE FROM lsa_item WHERE id = 'i1'")
    expect(await db.query('SELECT lsa_item_id FROM defect')).toEqual([{ lsa_item_id: null }])
    expect(await db.query('SELECT COUNT(*) AS n FROM lsa_due')).toEqual([{ n: 0 }])
    await db.run("DELETE FROM ship WHERE id = 's1'")
    for (const table of ['defect', 'ship_certificate', 'lsa_item']) expect(await db.query(`SELECT COUNT(*) AS n FROM ${table}`)).toEqual([{ n: 0 }])
  })

  it('applies a later migration on top of the latest database', async () => {
    const db = await freshDb()
    await migrate(db)
    await db.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p1', 'Keep Me', '', 't', 't')")
    const result = await migrate(db, [...MIGRATIONS, vNext])
    expect(result).toEqual({ from: LATEST_SCHEMA_VERSION, to: NEXT, applied: [`${NEXT}_add_study_note`] })
    expect(await tableNames(db)).toContain('study_note')
    expect(await db.query('SELECT full_name FROM person')).toEqual([{ full_name: 'Keep Me' }])
  })

  it('rolls back a failing migration and leaves user_version unchanged', async () => {
    const db = await freshDb()
    await migrate(db)
    const broken: Migration = {
      version: NEXT,
      name: 'broken',
      async up(tx) {
        await tx.exec('CREATE TABLE half_done (id TEXT PRIMARY KEY)')
        await tx.run('INSERT INTO nowhere VALUES (1)')
      },
    }
    await expect(migrate(db, [...MIGRATIONS, broken])).rejects.toBeInstanceOf(DatabaseError)
    await expect(migrate(db, [...MIGRATIONS, broken])).rejects.toThrow(new RegExp(`Migration ${NEXT} \\(broken\\) failed`))
    expect(await db.getUserVersion()).toBe(LATEST_SCHEMA_VERSION)
    expect(await tableNames(db)).not.toContain('half_done')
    // The database is still usable and can take a good migration afterwards.
    await migrate(db, [...MIGRATIONS, vNext])
    expect(await db.getUserVersion()).toBe(NEXT)
  })

  it('refuses a database newer than the app', async () => {
    const db = await freshDb()
    await db.setUserVersion(99)
    await expect(migrate(db)).rejects.toMatchObject({ name: 'AppError', code: 'unsupported' })
    await expect(migrate(db)).rejects.toBeInstanceOf(AppError)
  })

  it('validates the registry (consecutive versions from 1)', () => {
    expect(() => validateMigrations(MIGRATIONS)).not.toThrow()
    expect(() => validateMigrations([{ ...vNext }])).toThrow(/expected 1/)
    expect(() => validateMigrations([...MIGRATIONS, { ...vNext, version: NEXT + 1 }])).toThrow(new RegExp(`expected ${NEXT}`))
  })
})
