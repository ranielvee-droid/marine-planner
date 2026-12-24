import type { Migration } from './Migration'

/**
 * Schema v9: mock exams (`docs/exam-study.md`).
 *
 * `study_exam`: one row per paper. `items_json` holds its questions in order, each with the choice picked (as it was
 * worded), "look at this again", and after marking whether it was right; `question_id`s are of either kind, as in
 * `study_progress`. `finished_at` is null while a paper runs, and there is never more than one such paper.
 *
 * Frozen like every shipped migration.
 */
export const SCHEMA_V9_SQL = `
CREATE TABLE study_exam (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  category TEXT,
  seed INTEGER NOT NULL,
  pass_mark INTEGER NOT NULL,
  minutes INTEGER NOT NULL,
  day TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  items_json TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX idx_study_exam_started ON study_exam(person_id, started_at);
CREATE UNIQUE INDEX idx_study_exam_running ON study_exam(person_id) WHERE finished_at IS NULL;
`

export const mockExamMigration: Migration = {
  version: 9,
  name: 'mock_exam',
  async up(tx) {
    await tx.exec(SCHEMA_V9_SQL)
  },
}
