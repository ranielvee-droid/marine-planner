/** Mock exams (schema v9). Composing and marking a paper is `domain/studyExam.ts`; this module reads and writes. */
import { NotFoundError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { tryParseJson } from '@/domain/json'
import { examItemsSchema } from '@/domain/schemas'
import { isStudyCategory } from '@/domain/study'
import { type ExamItem, type StudyExam, EXAM_KINDS } from '@/domain/studyExam'
import type { StudyExamRow } from '@/domain/types'
import { type Executor, insertRow, validateWith, withTransaction } from './_shared'

/** Null for a row that cannot be read: it is left alone and not shown. */
function rowToExam(row: StudyExamRow): StudyExam | null {
  const parsed = tryParseJson(row.items_json)
  const items = parsed.ok ? examItemsSchema.safeParse(parsed.value) : null
  const kind = EXAM_KINDS.find((k) => k === row.kind)
  const startedAt = Date.parse(row.started_at)
  const finishedAt = row.finished_at === null ? null : Date.parse(row.finished_at)
  if (!items?.success || !kind || Number.isNaN(startedAt) || Number.isNaN(finishedAt)) return null
  return { id: row.id, kind, category: isStudyCategory(row.category) ? row.category : null, seed: row.seed, passMark: row.pass_mark, minutes: row.minutes, day: row.day, startedAt, finishedAt, items: items.data }
}

/** Every paper, the newest first. */
export async function listExams(db: Executor, personId: string): Promise<StudyExam[]> {
  const rows = await db.query<StudyExamRow>('SELECT * FROM study_exam WHERE person_id = ? ORDER BY started_at DESC, rowid DESC', [personId])
  return rows.flatMap((row) => rowToExam(row) ?? [])
}

export type NewExam = Omit<StudyExam, 'id' | 'finishedAt'>

/** Starts a paper. While another one runs, that one is returned instead. */
export async function startExam(db: Executor, personId: string, exam: NewExam, now: () => string = nowIso): Promise<StudyExam> {
  return withTransaction(db, async (tx) => {
    const [running] = await tx.query<StudyExamRow>('SELECT * FROM study_exam WHERE person_id = ? AND finished_at IS NULL', [personId])
    if (running) {
      const open = rowToExam(running)
      if (open) return open
      // It cannot be read, so it can never be handed in; it must not stand in the way of every new paper.
      await tx.run('DELETE FROM study_exam WHERE id = ?', [running.id])
    }
    const stamp = now()
    const id = newId()
    await insertRow(tx, 'study_exam', {
      id,
      person_id: personId,
      kind: exam.kind,
      category: exam.category,
      seed: exam.seed,
      pass_mark: exam.passMark,
      minutes: exam.minutes,
      day: exam.day,
      started_at: new Date(exam.startedAt).toISOString(),
      finished_at: null,
      items_json: JSON.stringify(validateWith(examItemsSchema, exam.items, 'exam')),
      created_at: stamp,
      updated_at: stamp,
    })
    return { ...exam, id, finishedAt: null }
  })
}

/** Stores the answers so far. A paper that was handed in no longer changes. */
export async function saveExamItems(db: Executor, personId: string, id: string, items: readonly ExamItem[], now: () => string = nowIso): Promise<void> {
  const done = await db.run('UPDATE study_exam SET items_json = ?, updated_at = ? WHERE id = ? AND person_id = ? AND finished_at IS NULL', [JSON.stringify(items), now(), id, personId])
  if (done.changes === 0) throw new NotFoundError('study_exam', id)
}

/** Stores a marked paper (`markExam`). */
export async function finishExam(db: Executor, personId: string, marked: StudyExam, now: () => string = nowIso): Promise<void> {
  if (marked.finishedAt === null) throw new Error('The exam is not marked')
  const done = await db.run('UPDATE study_exam SET items_json = ?, finished_at = ?, updated_at = ? WHERE id = ? AND person_id = ? AND finished_at IS NULL', [
    JSON.stringify(marked.items),
    new Date(marked.finishedAt).toISOString(),
    now(),
    marked.id,
    personId,
  ])
  if (done.changes === 0) throw new NotFoundError('study_exam', marked.id)
}

/** Deletes a paper and returns its row, for Undo. */
export async function deleteExam(db: Executor, personId: string, id: string): Promise<StudyExamRow> {
  return withTransaction(db, async (tx) => {
    const [row] = await tx.query<StudyExamRow>('SELECT * FROM study_exam WHERE id = ? AND person_id = ?', [id, personId])
    if (!row) throw new NotFoundError('study_exam', id)
    await tx.run('DELETE FROM study_exam WHERE id = ?', [id])
    return row
  })
}

export async function restoreExam(db: Executor, row: StudyExamRow): Promise<void> {
  await insertRow(db, 'study_exam', { ...row })
}

export const studyExamRepo = { list: listExams, start: startExam, saveItems: saveExamItems, finish: finishExam, delete: deleteExam, restore: restoreExam }
