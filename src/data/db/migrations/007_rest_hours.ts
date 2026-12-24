import type { Migration } from './Migration'

/**
 * Schema v7: the hours of rest record (owner's plan, section 6.6). One row per ship's day that was recorded; a
 * day without a row is not recorded, and is never taken as rest.
 *
 * - `day`: the ship's calendar date. `offset_min`: the ship's clock on that day (minutes east of UTC), so days
 *   with a clock change, and dates repeated or skipped at the date line, keep their true length. Together with
 *   the person they are unique: a repeated date has another offset.
 * - `work_json`: the work as [{ startMin, endMin }] in minutes from 00:00 of that day; the rest of it is rest.
 * - `confirmed_at`: set once the day has ended and the officer has looked at it; null while it is still a plan.
 *
 * A day belongs to the person, and to the contract that was current when it was recorded (cleared, never
 * deleted, when that contract is deleted). Frozen like every shipped migration.
 */
export const SCHEMA_V7_SQL = `
CREATE TABLE rest_day (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  assignment_id TEXT REFERENCES ship_assignment(id) ON DELETE SET NULL,
  day TEXT NOT NULL,
  offset_min INTEGER NOT NULL DEFAULT 0,
  work_json TEXT NOT NULL DEFAULT '[]',
  comment TEXT,
  confirmed_at TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_rest_day_person_day ON rest_day(person_id, day, offset_min);
CREATE INDEX idx_rest_day_assignment ON rest_day(assignment_id);
`

export const restHoursMigration: Migration = {
  version: 7,
  name: 'rest_hours',
  async up(tx) {
    await tx.exec(SCHEMA_V7_SQL)
  },
}
