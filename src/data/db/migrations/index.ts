/**
 * Schema migrations (docs/architecture.md §4.2). `PRAGMA user_version` holds the schema version.
 * `migrate(db)` applies every migration with `version > current`, in order, each in its own
 * transaction together with the `user_version` bump, so a failure leaves the version unchanged.
 */
import { AppError, DatabaseError } from '@/domain/errors'
import { type Database, isValidUserVersion } from '../Database'
import { initialMigration } from './001_initial'
import { meRegisterMigration } from './002_me_register'
import { shipRegisterMigration } from './003_ship_register'
import { removeShipRegisterMigration } from './004_remove_ship_register'
import { jobOrdersMigration } from './005_job_orders'
import { navLogMigration } from './006_nav_log'
import { restHoursMigration } from './007_rest_hours'
import { examStudyMigration } from './008_exam_study'
import { mockExamMigration } from './009_mock_exam'
import { colregsQuizMigration } from './010_colregs_quiz'
import type { Migration } from './Migration'

export type { Migration } from './Migration'
export { SCHEMA_V1_SQL, initialMigration } from './001_initial'
export { SCHEMA_V2_SQL, meRegisterMigration } from './002_me_register'
export { SCHEMA_V3_SQL, shipRegisterMigration } from './003_ship_register'
export {
  SCHEMA_V4_SQL,
  SETTING_KEYS_DROPPED_IN_V4,
  SETTING_PREFIX_DROPPED_IN_V4,
  TABLES_DROPPED_IN_V4,
  removeShipRegisterMigration,
} from './004_remove_ship_register'
export { SCHEMA_V5_SQL, jobOrdersMigration } from './005_job_orders'
export { SCHEMA_V6_SQL, navLogMigration } from './006_nav_log'
export { SCHEMA_V7_SQL, restHoursMigration } from './007_rest_hours'
export { SCHEMA_V8_SQL, examStudyMigration } from './008_exam_study'
export { SCHEMA_V9_SQL, mockExamMigration } from './009_mock_exam'
export { SCHEMA_V10_SQL, colregsQuizMigration } from './010_colregs_quiz'

/** Append-only registry. New phases add `00N_…` here. */
export const MIGRATIONS: readonly Migration[] = [
  initialMigration,
  meRegisterMigration,
  shipRegisterMigration,
  removeShipRegisterMigration,
  jobOrdersMigration,
  navLogMigration,
  restHoursMigration,
  examStudyMigration,
  mockExamMigration,
  colregsQuizMigration,
]

export const LATEST_SCHEMA_VERSION: number = MIGRATIONS[MIGRATIONS.length - 1]?.version ?? 0

export interface MigrateResult {
  from: number
  to: number
  /** `"<version>_<name>"` for each migration applied in this run. */
  applied: string[]
}

/** Versions must be consecutive integers starting at 1. */
export function validateMigrations(migrations: readonly Migration[]): void {
  migrations.forEach((m, index) => {
    if (!isValidUserVersion(m.version) || m.version !== index + 1) {
      throw new DatabaseError(`Migration "${m.name}" has version ${String(m.version)}; expected ${index + 1}`)
    }
    if (!m.name || typeof m.up !== 'function') {
      throw new DatabaseError(`Migration ${m.version} needs a name and an up() function`)
    }
  })
}

export async function migrate(db: Database, migrations: readonly Migration[] = MIGRATIONS): Promise<MigrateResult> {
  validateMigrations(migrations)
  const from = await db.getUserVersion()
  const latest = migrations[migrations.length - 1]?.version ?? 0
  if (from > latest) {
    throw new AppError('unsupported', `Database schema version ${from} is newer than this app supports (${latest})`, {
      current: from,
      supported: latest,
    })
  }
  const applied: string[] = []
  for (const migration of migrations) {
    if (migration.version <= from) continue
    try {
      await db.transaction(async (tx) => {
        await migration.up(tx)
        // Inside the transaction so a failure rolls the version back with the schema change.
        await tx.exec(`PRAGMA user_version = ${migration.version}`)
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      throw new DatabaseError(`Migration ${migration.version} (${migration.name}) failed: ${message}`, err, {
        version: migration.version,
        name: migration.name,
      })
    }
    const now = await db.getUserVersion()
    if (now !== migration.version) {
      throw new DatabaseError(`Migration ${migration.version} (${migration.name}) did not persist user_version (found ${now})`)
    }
    applied.push(`${migration.version}_${migration.name}`)
  }
  return { from, to: await db.getUserVersion(), applied }
}
