import type { Migration } from './Migration'

/**
 * Schema v8: exam study (owner's plan, section 6.8).
 *
 * - `study_question`: the officer's own questions. The questions that come with the app are not stored: their
 *   ids ('nav-001') are fixed in the app. `wrong_json`: the wrong choices as a list of texts, empty for a card
 *   that the officer checks for themselves.
 * - `study_progress`: one row per question that was asked or taken out. `question_id` holds either kind of id,
 *   so it has no foreign key. `step`, `due_day`, `first_day` and `last_day` belong to the rules in
 *   `domain/study.ts`; days are ship's dates.
 * - `study_answer`: one row per answer that counts, for the charts. It stays when an own question is deleted.
 *
 * Frozen like every shipped migration.
 */
export const SCHEMA_V8_SQL = `
CREATE TABLE study_question (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  prompt TEXT NOT NULL,
  answer TEXT NOT NULL,
  wrong_json TEXT NOT NULL DEFAULT '[]',
  explanation TEXT,
  reference TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX idx_study_question_person ON study_question(person_id);
CREATE TABLE study_progress (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  step INTEGER NOT NULL DEFAULT 0,
  due_day TEXT NOT NULL,
  first_day TEXT NOT NULL,
  last_day TEXT NOT NULL,
  asked INTEGER NOT NULL DEFAULT 0,
  right_count INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_study_progress_question ON study_progress(person_id, question_id);
CREATE TABLE study_answer (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  category TEXT NOT NULL,
  day TEXT NOT NULL,
  result TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX idx_study_answer_day ON study_answer(person_id, day);
`

export const examStudyMigration: Migration = {
  version: 8,
  name: 'exam_study',
  async up(tx) {
    await tx.exec(SCHEMA_V8_SQL)
  },
}
