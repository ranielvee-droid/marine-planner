import type { Migration } from './Migration'

/**
 * Schema v6: the navigation log (owner, 14 Dec 2026: "calculates LOP, azimuth, gyro error", "with a log").
 * One row per saved result of a navigation tool: a sight (LOP), a fix, a gyro error by Sun azimuth, by
 * amplitude or by a star or planet.
 *
 * - `kind`: 'sight' | 'fix' | 'sunAzimuth' | 'amplitude' | 'bodyAzimuth'.
 * - `observed_at`: the UTC instant of the observation (ISO 8601); for a fix, the fix time.
 * - `lat` / `lon`: degrees, north and east positive: the DR of a sight or a gyro check, the fix position.
 * - `body`: the core's body id ('sun', 'moon', 'venus', 'star:Sirius'); null for a fix.
 * - `inputs_json`: what was entered, so a sight can be reduced again in a fix.
 * - `results_json`: the key figures (numbers, degrees and nautical miles).
 * - `steps_json`: the working steps as the core returned them ({ key, label, value, num?, unit? }).
 * - `warnings_json`: the core's warnings, as plain sentences.
 *
 * An entry belongs to the person, and to the contract that was current when it was saved (cleared, never
 * deleted, when that contract is deleted). Frozen like every shipped migration.
 */
export const SCHEMA_V6_SQL = `
CREATE TABLE nav_log (
  id TEXT PRIMARY KEY,
  person_id TEXT REFERENCES person(id) ON DELETE CASCADE,
  assignment_id TEXT REFERENCES ship_assignment(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  lat REAL,
  lon REAL,
  body TEXT,
  inputs_json TEXT NOT NULL DEFAULT '{}',
  results_json TEXT NOT NULL DEFAULT '{}',
  steps_json TEXT NOT NULL DEFAULT '[]',
  warnings_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX idx_nav_log_person ON nav_log(person_id);
CREATE INDEX idx_nav_log_observed ON nav_log(observed_at);
CREATE INDEX idx_nav_log_kind ON nav_log(kind);
`

export const navLogMigration: Migration = {
  version: 6,
  name: 'nav_log',
  async up(tx) {
    await tx.exec(SCHEMA_V6_SQL)
  },
}
