import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { AppError, DatabaseError } from '@/domain/errors'
import { type SqlJsDatabase, createSqlJsDatabase, loadNodeWasmBinary } from '../sqljs'
import { TABLES } from '../tables'
import { LATEST_SCHEMA_VERSION, MIGRATIONS, type Migration, TABLES_DROPPED_IN_V4, migrate, validateMigrations } from './index'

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
const V5_INDEXES = ['idx_job_order_assignment', 'idx_job_order_due', 'idx_job_order_person']
const V6_INDEXES = ['idx_nav_log_kind', 'idx_nav_log_observed', 'idx_nav_log_person']
const V7_INDEXES = ['idx_rest_day_assignment', 'idx_rest_day_person_day']
const V8_INDEXES = ['idx_study_answer_day', 'idx_study_progress_question', 'idx_study_question_person']
const V9_INDEXES = ['idx_study_exam_running', 'idx_study_exam_started']
const V10_INDEXES = ['idx_colregs_answer_person']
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
    expect(LATEST_SCHEMA_VERSION).toBe(10)
    expect(result).toEqual({ from: 0, to: 10, applied: ['1_initial', '2_me_register', '3_ship_register', '4_remove_ship_register', '5_job_orders', '6_nav_log', '7_rest_hours', '8_exam_study', '9_mock_exam', '10_colregs_quiz'] })
    expect(await db.getUserVersion()).toBe(LATEST_SCHEMA_VERSION)
    expect(await tableNames(db)).toEqual([...TABLES].sort())
    const indexes = await db.query<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%' ORDER BY name")
    expect(indexes.map((i) => i.name)).toEqual(['idx_assignment_current', 'idx_assignment_person', 'idx_attachment_owner', ...V2_INDEXES, ...V5_INDEXES, ...V6_INDEXES, ...V7_INDEXES, ...V8_INDEXES, ...V9_INDEXES, ...V10_INDEXES].sort())
  })

  it('is a no-op when run again', async () => {
    const db = await freshDb()
    await migrate(db)
    const again = await migrate(db)
    expect(again).toEqual({ from: 10, to: 10, applied: [] })
    expect(await db.getUserVersion()).toBe(10)
  })

  it('upgrades a v1 database with data to the latest without losing anything', async () => {
    const db = await freshDb()
    await migrate(db, MIGRATIONS.slice(0, 1))
    expect(await db.getUserVersion()).toBe(1)
    await db.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p1', 'Keep Me', 'Third Officer', 't', 't')")
    await db.run("INSERT INTO ship (id, name, created_at, updated_at) VALUES ('s1', 'MV Old', 't', 't')")
    await db.run("INSERT INTO ship_assignment (id, person_id, ship_id, rank, created_at, updated_at) VALUES ('a1', 'p1', 's1', 'Third Officer', 't', 't')")
    const result = await migrate(db)
    expect(result).toEqual({ from: 1, to: 10, applied: ['2_me_register', '3_ship_register', '4_remove_ship_register', '5_job_orders', '6_nav_log', '7_rest_hours', '8_exam_study', '9_mock_exam', '10_colregs_quiz'] })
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

  it('upgrades a v2 database with data through v3 to v4, keeping the ship and the person', async () => {
    const db = await freshDb()
    await migrate(db, MIGRATIONS.slice(0, 2))
    await db.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p1', 'Keep Me', '', 't', 't')")
    await db.run("INSERT INTO ship (id, name, grt, kw, created_at, updated_at) VALUES ('s1', 'MV Old', 32000, 9800, 't', 't')")
    await db.run("INSERT INTO certificate (id, person_id, created_at, updated_at) VALUES ('c1', 'p1', 't', 't')")
    expect(await migrate(db)).toEqual({ from: 2, to: 10, applied: ['3_ship_register', '4_remove_ship_register', '5_job_orders', '6_nav_log', '7_rest_hours', '8_exam_study', '9_mock_exam', '10_colregs_quiz'] })
    expect(await db.query('SELECT id FROM certificate')).toEqual([{ id: 'c1' }])
    expect(await db.query('SELECT name, grt, kw FROM ship')).toEqual([{ name: 'MV Old', grt: 32000, kw: 9800 }])
  })

  it('v4 drops the ship register with its photos, scans, settings and drafts, and keeps everything else', async () => {
    const db = await freshDb()
    await migrate(db, MIGRATIONS.slice(0, 3))
    expect(await tableNames(db)).toEqual(expect.arrayContaining([...TABLES_DROPPED_IN_V4]))
    await db.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p1', 'Keep Me', '', 't', 't')")
    await db.run("INSERT INTO ship (id, name, grt, kw, created_at, updated_at) VALUES ('s1', 'MV Example', 32000, 9800, 't', 't')")
    await db.run("INSERT INTO ship_assignment (id, person_id, ship_id, rank, is_current, created_at, updated_at) VALUES ('a1', 'p1', 's1', 'Third Officer', 1, 't', 't')")
    await db.run("INSERT INTO certificate (id, person_id, created_at, updated_at) VALUES ('c1', 'p1', 't', 't')")
    await db.run("INSERT INTO lsa_item (id, ship_id, created_at, updated_at) VALUES ('i1', 's1', 't', 't')")
    await db.run("INSERT INTO lsa_due (id, ship_id, item_id, kind, created_at, updated_at) VALUES ('d1', 's1', 'i1', 'service', 't', 't')")
    await db.run("INSERT INTO lsa_service_log (id, ship_id, item_id, due_id, kind, done_date, created_at) VALUES ('l1', 's1', 'i1', 'd1', 'service', '2026-12-01', 't')")
    await db.run("INSERT INTO checklist_template (id, ship_id, created_at, updated_at) VALUES ('t1', 's1', 't', 't')")
    await db.run("INSERT INTO checklist_template_item (id, ship_id, template_id, created_at, updated_at) VALUES ('ti1', 's1', 't1', 't', 't')")
    await db.run("INSERT INTO checklist_record (id, ship_id, template_id, performed_date, created_at, updated_at) VALUES ('r1', 's1', 't1', '2026-12-01', 't', 't')")
    await db.run("INSERT INTO checklist_record_item (id, ship_id, record_id, template_item_id, created_at, updated_at) VALUES ('ri1', 's1', 'r1', 'ti1', 't', 't')")
    await db.run("INSERT INTO defect (id, ship_id, lsa_item_id, checklist_record_item_id, opened_date, created_at, updated_at) VALUES ('f1', 's1', 'i1', 'ri1', '2026-12-01', 't', 't')")
    await db.run("INSERT INTO ship_certificate (id, ship_id, created_at, updated_at) VALUES ('sc1', 's1', 't', 't')")
    const attachment = "INSERT INTO attachment (id, owner_table, owner_id, kind, file_name, mime, size_bytes, sha256, created_at) VALUES (?, ?, ?, 'photo', 'photo.jpg', 'image/jpeg', 1, 'x', 't')"
    const owners: Array<[string, string, string]> = [
      ['att-lsa', 'lsa_item', 'i1'],
      ['att-line', 'checklist_record_item', 'ri1'],
      ['att-defect', 'defect', 'f1'],
      ['att-scan', 'ship_certificate', 'sc1'],
      ['att-cert', 'certificate', 'c1'],
      ['att-person', 'person', 'p1'],
    ]
    for (const [id, table, owner] of owners) {
      await db.run(attachment, [id, table, owner])
    }
    const setting = "INSERT INTO app_setting (key, value_json, updated_at) VALUES (?, ?, 't')"
    for (const key of ['shipAlerts', 'checklists', 'draft.checklist.t1', 'draft.certificate', 'alerts']) await db.run(setting, [key, '{}'])

    expect(await migrate(db)).toEqual({ from: 3, to: 10, applied: ['4_remove_ship_register', '5_job_orders', '6_nav_log', '7_rest_hours', '8_exam_study', '9_mock_exam', '10_colregs_quiz'] })

    const names = await tableNames(db)
    for (const table of TABLES_DROPPED_IN_V4) expect(names).not.toContain(table)
    expect(names).toEqual([...TABLES].sort())
    expect(await db.query('SELECT id FROM attachment ORDER BY id')).toEqual([{ id: 'att-cert' }, { id: 'att-person' }])
    expect(await db.query('SELECT key FROM app_setting ORDER BY key')).toEqual([{ key: 'alerts' }, { key: 'draft.certificate' }])
    expect(await db.query('SELECT name, grt, kw FROM ship')).toEqual([{ name: 'MV Example', grt: 32000, kw: 9800 }])
    expect(await db.query('SELECT id, is_current FROM ship_assignment')).toEqual([{ id: 'a1', is_current: 1 }])
    expect(await db.query('SELECT id FROM certificate')).toEqual([{ id: 'c1' }])
    const v3Indexes = await db.query("SELECT name FROM sqlite_master WHERE type = 'index' AND (name LIKE '%lsa%' OR name LIKE '%checklist%' OR name LIKE '%defect%' OR name LIKE '%ship_certificate%')")
    expect(v3Indexes).toEqual([])
    // The remaining foreign keys are intact.
    expect(await db.query('PRAGMA foreign_key_check')).toEqual([])
  })

  it('v5 adds job orders to a v4 database with data; jobs follow the person and keep their job when the contract goes', async () => {
    const db = await freshDb()
    await migrate(db, MIGRATIONS.slice(0, 4))
    expect(await tableNames(db)).not.toContain('job_order')
    await db.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p1', 'Keep Me', '', 't', 't')")
    await db.run("INSERT INTO ship (id, name, created_at, updated_at) VALUES ('s1', 'MV Example', 't', 't')")
    await db.run("INSERT INTO ship_assignment (id, person_id, ship_id, rank, is_current, created_at, updated_at) VALUES ('a1', 'p1', 's1', 'Third Officer', 1, 't', 't')")
    expect(await migrate(db)).toEqual({ from: 4, to: 10, applied: ['5_job_orders', '6_nav_log', '7_rest_hours', '8_exam_study', '9_mock_exam', '10_colregs_quiz'] })
    expect(await db.query('SELECT full_name FROM person')).toEqual([{ full_name: 'Keep Me' }])
    await db.run("INSERT INTO job_order (id, person_id, assignment_id, title, due_at, created_at, updated_at) VALUES ('j1', 'p1', 'a1', 'Check the pilot ladder', '2026-12-14T08:00:00.000Z', 't', 't')")
    // Defaults: whole-day due at offset 0, to do, no reminder, normal priority.
    expect(await db.query("SELECT due_offset_min, due_has_time, status, reminder, priority, start_at FROM job_order WHERE id = 'j1'")).toEqual([
      { due_offset_min: 0, due_has_time: 0, status: 'to_do', reminder: 'none', priority: 'normal', start_at: null },
    ])
    // The contract is deleted: the job stays, untied. The person is deleted: the job goes with them.
    await db.run("DELETE FROM ship_assignment WHERE id = 'a1'")
    expect(await db.query("SELECT assignment_id FROM job_order WHERE id = 'j1'")).toEqual([{ assignment_id: null }])
    await expect(db.run("INSERT INTO job_order (id, person_id, title, due_at, created_at, updated_at) VALUES ('j2', 'nobody', 'x', 'd', 't', 't')")).rejects.toThrow()
    await expect(db.run("INSERT INTO job_order (id, person_id, title, created_at, updated_at) VALUES ('j3', 'p1', 'no due', 't', 't')")).rejects.toThrow()
    await db.run("DELETE FROM person WHERE id = 'p1'")
    expect(await db.query('SELECT COUNT(*) AS n FROM job_order')).toEqual([{ n: 0 }])
    expect(await db.query('PRAGMA foreign_key_check')).toEqual([])
  })

  it('v6 adds the navigation log to a v5 database with data; entries follow the person and keep their result when the contract goes', async () => {
    const db = await freshDb()
    await migrate(db, MIGRATIONS.slice(0, 5))
    expect(await tableNames(db)).not.toContain('nav_log')
    await db.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p1', 'Keep Me', '', 't', 't')")
    await db.run("INSERT INTO ship (id, name, created_at, updated_at) VALUES ('s1', 'MV Example', 't', 't')")
    await db.run("INSERT INTO ship_assignment (id, person_id, ship_id, rank, is_current, created_at, updated_at) VALUES ('a1', 'p1', 's1', 'Third Officer', 1, 't', 't')")
    expect(await migrate(db)).toEqual({ from: 5, to: 10, applied: ['6_nav_log', '7_rest_hours', '8_exam_study', '9_mock_exam', '10_colregs_quiz'] })
    await db.run("INSERT INTO nav_log (id, person_id, assignment_id, kind, observed_at, created_at, updated_at) VALUES ('n1', 'p1', 'a1', 'sight', '2026-06-21T08:30:00.000Z', 't', 't')")
    // An entry saved before any person exists is allowed (the tools work before onboarding).
    await db.run("INSERT INTO nav_log (id, kind, observed_at, created_at, updated_at) VALUES ('n2', 'fix', '2026-06-21T08:30:00.000Z', 't', 't')")
    expect(await db.query("SELECT inputs_json, results_json, steps_json, warnings_json FROM nav_log WHERE id = 'n1'")).toEqual([
      { inputs_json: '{}', results_json: '{}', steps_json: '[]', warnings_json: '[]' },
    ])
    await expect(db.run("INSERT INTO nav_log (id, person_id, kind, observed_at, created_at, updated_at) VALUES ('n3', 'nobody', 'sight', 'd', 't', 't')")).rejects.toThrow()
    await db.run("DELETE FROM ship_assignment WHERE id = 'a1'")
    expect(await db.query("SELECT assignment_id FROM nav_log WHERE id = 'n1'")).toEqual([{ assignment_id: null }])
    await db.run("DELETE FROM person WHERE id = 'p1'")
    expect(await db.query('SELECT id FROM nav_log')).toEqual([{ id: 'n2' }])
    expect(await db.query('PRAGMA foreign_key_check')).toEqual([])
  })

  it('v7 adds the hours of rest to a v6 database with data; a date is recorded once per ship’s time', async () => {
    const db = await freshDb()
    await migrate(db, MIGRATIONS.slice(0, 6))
    expect(await tableNames(db)).not.toContain('rest_day')
    await db.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p1', 'Keep Me', '', 't', 't')")
    await db.run("INSERT INTO ship (id, name, created_at, updated_at) VALUES ('s1', 'MV Example', 't', 't')")
    await db.run("INSERT INTO ship_assignment (id, person_id, ship_id, rank, is_current, created_at, updated_at) VALUES ('a1', 'p1', 's1', 'Third Officer', 1, 't', 't')")
    expect(await migrate(db)).toEqual({ from: 6, to: 10, applied: ['7_rest_hours', '8_exam_study', '9_mock_exam', '10_colregs_quiz'] })
    await db.run("INSERT INTO rest_day (id, person_id, assignment_id, day, offset_min, created_at, updated_at) VALUES ('r1', 'p1', 'a1', '2026-12-10', 720, 't', 't')")
    // The same date again at the date line has another offset; at the same offset it is refused.
    await db.run("INSERT INTO rest_day (id, person_id, day, offset_min, created_at, updated_at) VALUES ('r2', 'p1', '2026-12-10', -720, 't', 't')")
    await expect(db.run("INSERT INTO rest_day (id, person_id, day, offset_min, created_at, updated_at) VALUES ('r3', 'p1', '2026-12-10', 720, 't', 't')")).rejects.toThrow()
    expect(await db.query("SELECT work_json, comment, confirmed_at FROM rest_day WHERE id = 'r1'")).toEqual([{ work_json: '[]', comment: null, confirmed_at: null }])
    await db.run("DELETE FROM ship_assignment WHERE id = 'a1'")
    expect(await db.query("SELECT assignment_id FROM rest_day WHERE id = 'r1'")).toEqual([{ assignment_id: null }])
    await db.run("DELETE FROM person WHERE id = 'p1'")
    expect(await db.query('SELECT COUNT(*) AS n FROM rest_day')).toEqual([{ n: 0 }])
    expect(await db.query('PRAGMA foreign_key_check')).toEqual([])
  })

  it('v8 adds the exam study to a v7 database with data; a question has one progress per person', async () => {
    const db = await freshDb()
    await migrate(db, MIGRATIONS.slice(0, 7))
    expect(await tableNames(db)).not.toContain('study_question')
    await db.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p1', 'Keep Me', '', 't', 't')")
    expect(await migrate(db)).toEqual({ from: 7, to: 10, applied: ['8_exam_study', '9_mock_exam', '10_colregs_quiz'] })
    const progress = (id: string) => db.run(`INSERT INTO study_progress (id, person_id, question_id, due_day, first_day, last_day, created_at, updated_at) VALUES ('${id}', 'p1', 'nav-001', '2026-12-24', '2026-12-24', '2026-12-24', 't', 't')`)
    await progress('s1')
    await expect(progress('s2')).rejects.toThrow()
    await db.run("INSERT INTO study_question (id, person_id, category, prompt, answer, created_at, updated_at) VALUES ('q1', 'p1', 'cargo', 'A?', 'B', 't', 't')")
    await db.run("INSERT INTO study_answer (id, person_id, question_id, category, day, result, created_at, updated_at) VALUES ('a1', 'p1', 'nav-001', 'navigation', '2026-12-24', 'right', 't', 't')")
    await db.run("DELETE FROM person WHERE id = 'p1'")
    for (const table of ['study_question', 'study_progress', 'study_answer']) expect(await db.query(`SELECT id FROM ${table}`), table).toEqual([])
  })

  it('v9 adds mock exams to a v8 database with data; only one can run at a time', async () => {
    const db = await freshDb()
    await migrate(db, MIGRATIONS.slice(0, 8))
    await db.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p1', 'Keep Me', '', 't', 't')")
    await db.run("INSERT INTO study_answer (id, person_id, question_id, category, day, result, created_at, updated_at) VALUES ('a1', 'p1', 'nav-001', 'navigation', '2026-12-24', 'right', 't', 't')")
    expect(await migrate(db)).toEqual({ from: 8, to: 10, applied: ['9_mock_exam', '10_colregs_quiz'] })
    expect(await db.query('SELECT id FROM study_answer')).toEqual([{ id: 'a1' }])
    const exam = (id: string, finished: string) =>
      db.run(`INSERT INTO study_exam (id, person_id, kind, seed, pass_mark, minutes, day, started_at, finished_at, items_json, created_at, updated_at) VALUES ('${id}', 'p1', 'full', 1, 70, 90, '2026-12-24', 't', ${finished}, '[]', 't', 't')`)
    await exam('e1', "'t'")
    await exam('e2', "'t'")
    await exam('e3', 'NULL')
    await expect(exam('e4', 'NULL')).rejects.toThrow()
    await db.run("DELETE FROM person WHERE id = 'p1'")
    expect(await db.query('SELECT id FROM study_exam')).toEqual([])
  })

  it('v10 adds the answers of the picture quiz to a v9 database with data', async () => {
    const db = await freshDb()
    await migrate(db, MIGRATIONS.slice(0, 9))
    await db.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p1', 'Keep Me', '', 't', 't')")
    expect(await migrate(db)).toEqual({ from: 9, to: 10, applied: ['10_colregs_quiz'] })
    const answer = (id: string, right: number) => db.run(`INSERT INTO colregs_answer (id, person_id, day, topic, item, was_right, created_at, updated_at) VALUES ('${id}', 'p1', '2026-12-24', 'lights', 'lights:nuc', ${right}, 't', 't')`)
    await answer('a1', 1)
    await expect(answer('a2', 2)).rejects.toThrow()
    await db.run("DELETE FROM person WHERE id = 'p1'")
    expect(await db.query('SELECT id FROM colregs_answer')).toEqual([])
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
