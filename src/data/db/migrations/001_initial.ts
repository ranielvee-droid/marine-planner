import type { Migration } from './Migration'

/** Schema v1 (docs/architecture.md §4.3). `PRAGMA foreign_keys = ON` is applied at open, not here. */
export const SCHEMA_V1_SQL = `
CREATE TABLE person (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL DEFAULT '',
  rank TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE ship (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  imo TEXT, call_sign TEXT, flag TEXT, ship_type TEXT, mmsi TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE ship_assignment (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  ship_id TEXT NOT NULL REFERENCES ship(id) ON DELETE CASCADE,
  rank TEXT NOT NULL DEFAULT '',
  sign_on_date TEXT,
  contract_months INTEGER,
  planned_sign_off_date TEXT,
  sign_off_date TEXT,
  is_current INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE watch_schedule (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES ship_assignment(id) ON DELETE CASCADE,
  pattern TEXT NOT NULL,
  blocks_json TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE app_setting (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE error_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL, level TEXT NOT NULL,
  source TEXT, message TEXT NOT NULL, stack TEXT, context_json TEXT
);
CREATE TABLE backup_log (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL, kind TEXT NOT NULL,
  file_name TEXT, size_bytes INTEGER, encrypted INTEGER NOT NULL DEFAULT 0,
  ok INTEGER NOT NULL DEFAULT 1, message TEXT
);
CREATE TABLE attachment (
  id TEXT PRIMARY KEY,
  owner_table TEXT NOT NULL, owner_id TEXT NOT NULL, kind TEXT NOT NULL,
  file_name TEXT NOT NULL, mime TEXT NOT NULL, size_bytes INTEGER, sha256 TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_assignment_person ON ship_assignment(person_id);
CREATE INDEX idx_assignment_current ON ship_assignment(is_current);
CREATE INDEX idx_attachment_owner ON attachment(owner_table, owner_id);
`

export const initialMigration: Migration = {
  version: 1,
  name: 'initial',
  async up(tx) {
    await tx.exec(SCHEMA_V1_SQL)
  },
}
