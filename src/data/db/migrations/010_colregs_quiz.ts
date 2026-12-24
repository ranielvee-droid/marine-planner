import type { Migration } from './Migration'

/**
 * Schema v10: the picture quiz of the COLREGs (`docs/colregs.md`).
 *
 * `colregs_answer`: one row per answer. `item` names what was asked (`lights:trawl`), so progress is counted per item
 * and a changed drawing of the same case keeps its history. `was_right` is 1 or 0.
 *
 * Frozen like every shipped migration.
 */
export const SCHEMA_V10_SQL = `
CREATE TABLE colregs_answer (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  topic TEXT NOT NULL,
  item TEXT NOT NULL,
  was_right INTEGER NOT NULL CHECK (was_right IN (0, 1)),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX idx_colregs_answer_person ON colregs_answer(person_id, created_at);
`

export const colregsQuizMigration: Migration = {
  version: 10,
  name: 'colregs_quiz',
  async up(tx) {
    await tx.exec(SCHEMA_V10_SQL)
  },
}
