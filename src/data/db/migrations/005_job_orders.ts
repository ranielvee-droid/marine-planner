import type { Migration } from './Migration'

/**
 * Schema v5: the duty calendar's job orders (owner, 14 Dec 2026: "Calendar for duty can input job
 * order"). A job order belongs to the person and to the contract that was current when it was given,
 * so jobs follow contracts; deleting the contract clears the link and keeps the job.
 *
 * Times are ship's time, stored as the UTC instant (`*_at`, ISO 8601) plus the zone offset in force when
 * it was entered (`*_offset_min`). `*_has_time` = 0 means a whole ship's day: `*_at` is then 00:00 of that
 * day at that offset. The due moment is required; the start is optional.
 *
 * Frozen like every shipped migration.
 */
export const SCHEMA_V5_SQL = `
CREATE TABLE job_order (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  assignment_id TEXT REFERENCES ship_assignment(id) ON DELETE SET NULL,
  title TEXT NOT NULL DEFAULT '',
  details TEXT,
  given_by TEXT,
  start_at TEXT,
  start_offset_min INTEGER,
  start_has_time INTEGER NOT NULL DEFAULT 0,
  due_at TEXT NOT NULL,
  due_offset_min INTEGER NOT NULL DEFAULT 0,
  due_has_time INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'to_do',
  done_at TEXT,
  notes TEXT,
  reminder TEXT NOT NULL DEFAULT 'none',
  priority TEXT NOT NULL DEFAULT 'normal',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX idx_job_order_person ON job_order(person_id);
CREATE INDEX idx_job_order_assignment ON job_order(assignment_id);
CREATE INDEX idx_job_order_due ON job_order(due_at);
`

export const jobOrdersMigration: Migration = {
  version: 5,
  name: 'job_orders',
  async up(tx) {
    await tx.exec(SCHEMA_V5_SQL)
  },
}
