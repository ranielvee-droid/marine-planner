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

const v2: Migration = {
  version: 2,
  name: 'add_certificate',
  async up(tx) {
    await tx.exec('CREATE TABLE certificate (id TEXT PRIMARY KEY, person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)')
  },
}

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
    expect(LATEST_SCHEMA_VERSION).toBe(1)
    expect(result).toEqual({ from: 0, to: 1, applied: ['1_initial'] })
    expect(await db.getUserVersion()).toBe(LATEST_SCHEMA_VERSION)
    expect(await tableNames(db)).toEqual([...TABLES].sort())
    const indexes = await db.query<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%' ORDER BY name")
    expect(indexes.map((i) => i.name)).toEqual(['idx_assignment_current', 'idx_assignment_person', 'idx_attachment_owner'])
  })

  it('is a no-op when run again', async () => {
    const db = await freshDb()
    await migrate(db)
    const again = await migrate(db)
    expect(again).toEqual({ from: 1, to: 1, applied: [] })
    expect(await db.getUserVersion()).toBe(1)
  })

  it('applies a later migration on top of an existing v1 database', async () => {
    const db = await freshDb()
    await migrate(db)
    await db.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p1', 'Keep Me', '', 't', 't')")
    const result = await migrate(db, [...MIGRATIONS, v2])
    expect(result).toEqual({ from: 1, to: 2, applied: ['2_add_certificate'] })
    expect(await tableNames(db)).toContain('certificate')
    expect(await db.query('SELECT full_name FROM person')).toEqual([{ full_name: 'Keep Me' }])
  })

  it('rolls back a failing migration and leaves user_version unchanged', async () => {
    const db = await freshDb()
    await migrate(db)
    const broken: Migration = {
      version: 2,
      name: 'broken',
      async up(tx) {
        await tx.exec('CREATE TABLE half_done (id TEXT PRIMARY KEY)')
        await tx.run('INSERT INTO nowhere VALUES (1)')
      },
    }
    await expect(migrate(db, [...MIGRATIONS, broken])).rejects.toBeInstanceOf(DatabaseError)
    await expect(migrate(db, [...MIGRATIONS, broken])).rejects.toThrow(/Migration 2 \(broken\) failed/)
    expect(await db.getUserVersion()).toBe(1)
    expect(await tableNames(db)).not.toContain('half_done')
    // The database is still usable and can take a good migration afterwards.
    await migrate(db, [...MIGRATIONS, v2])
    expect(await db.getUserVersion()).toBe(2)
  })

  it('refuses a database newer than the app', async () => {
    const db = await freshDb()
    await db.setUserVersion(99)
    await expect(migrate(db)).rejects.toMatchObject({ name: 'AppError', code: 'unsupported' })
    await expect(migrate(db)).rejects.toBeInstanceOf(AppError)
  })

  it('validates the registry (consecutive versions from 1)', () => {
    expect(() => validateMigrations(MIGRATIONS)).not.toThrow()
    expect(() => validateMigrations([{ ...v2 }])).toThrow(/expected 1/)
    expect(() => validateMigrations([...MIGRATIONS, { ...v2, version: 3 }])).toThrow(/expected 2/)
  })
})
