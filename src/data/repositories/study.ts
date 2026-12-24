/**
 * Exam study repository (schema v8): the officer's own questions, how far each question has come, and the answers
 * given. The rules live in `domain/study.ts`; this module only reads and writes.
 */
import { NotFoundError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { tryParseJson } from '@/domain/json'
import { type OwnQuestionInput, ownQuestionInputSchema, studyWrongSchema } from '@/domain/schemas'
import { type StudyAnswerLine, type StudyQuestion, type StudyResult, type StudyState, STUDY_RESULTS, applyAnswer, isStudyCategory } from '@/domain/study'
import type { StudyAnswerRow, StudyProgressRow, StudyQuestionRow, Ymd } from '@/domain/types'
import { type Executor, asIntOrNull, asTextOrNull, boolToInt, insertRow, intToBool, validateWith, withTransaction } from './_shared'

export type { OwnQuestionInput } from '@/domain/schemas'

function rowToQuestion(row: StudyQuestionRow): StudyQuestion {
  const parsed = tryParseJson(row.wrong_json)
  const wrong = parsed.ok ? studyWrongSchema.safeParse(parsed.value) : null
  return {
    id: row.id,
    category: isStudyCategory(row.category) ? row.category : 'navigation',
    prompt: row.prompt,
    answer: row.answer,
    // Choices that cannot be read turn the question into a card; its answer is still there.
    wrong: wrong?.success ? wrong.data : [],
    explanation: asTextOrNull(row.explanation),
    reference: asTextOrNull(row.reference),
    figure: null,
    own: true,
  }
}

function rowToState(row: StudyProgressRow): StudyState {
  return {
    questionId: row.question_id,
    step: asIntOrNull(row.step) ?? 0,
    due: row.due_day,
    first: row.first_day,
    last: row.last_day,
    asked: asIntOrNull(row.asked) ?? 0,
    right: asIntOrNull(row.right_count) ?? 0,
    hidden: intToBool(row.hidden),
  }
}

export async function listOwnQuestions(db: Executor, personId: string): Promise<StudyQuestion[]> {
  const rows = await db.query<StudyQuestionRow>('SELECT * FROM study_question WHERE person_id = ? ORDER BY created_at ASC, rowid ASC', [personId])
  return rows.map(rowToQuestion)
}

export async function listStudyStates(db: Executor, personId: string): Promise<StudyState[]> {
  return (await db.query<StudyProgressRow>('SELECT * FROM study_progress WHERE person_id = ? ORDER BY rowid ASC', [personId])).map(rowToState)
}

/** The answers from `from` on (ship's dates), oldest first. */
export async function listStudyAnswers(db: Executor, personId: string, from: Ymd): Promise<StudyAnswerLine[]> {
  const rows = await db.query<StudyAnswerRow>('SELECT * FROM study_answer WHERE person_id = ? AND day >= ? ORDER BY day ASC, rowid ASC', [personId, from])
  return rows.flatMap(({ category, day, result }) => (isStudyCategory(category) && (STUDY_RESULTS as readonly string[]).includes(result) ? [{ category, day, result: result as StudyResult }] : []))
}

async function readState(db: Executor, personId: string, questionId: string): Promise<StudyState | null> {
  const rows = await db.query<StudyProgressRow>('SELECT * FROM study_progress WHERE person_id = ? AND question_id = ?', [personId, questionId])
  return rows[0] ? rowToState(rows[0]) : null
}

async function writeState(tx: Executor, personId: string, s: StudyState, stamp: string): Promise<void> {
  const changed = await tx.run(
    'UPDATE study_progress SET step = ?, due_day = ?, first_day = ?, last_day = ?, asked = ?, right_count = ?, hidden = ?, updated_at = ? WHERE person_id = ? AND question_id = ?',
    [s.step, s.due, s.first, s.last, s.asked, s.right, boolToInt(s.hidden), stamp, personId, s.questionId],
  )
  if (changed.changes > 0) return
  await insertRow(tx, 'study_progress', {
    id: newId(),
    person_id: personId,
    question_id: s.questionId,
    step: s.step,
    due_day: s.due,
    first_day: s.first,
    last_day: s.last,
    asked: s.asked,
    right_count: s.right,
    hidden: boolToInt(s.hidden),
    created_at: stamp,
    updated_at: stamp,
  })
}

/** An answer as stored, with the state before it, so the officer can still say "I guessed". */
export interface RecordedAnswer {
  id: string
  questionId: string
  day: Ymd
  before: StudyState | null
  state: StudyState
}

export async function recordStudyAnswer(db: Executor, personId: string, question: Pick<StudyQuestion, 'id' | 'category'>, result: StudyResult, day: Ymd, now: () => string = nowIso): Promise<RecordedAnswer> {
  return withTransaction(db, async (tx) => {
    const stamp = now()
    const before = await readState(tx, personId, question.id)
    const state = applyAnswer(question.id, before, result, day)
    await writeState(tx, personId, state, stamp)
    const id = newId()
    await insertRow(tx, 'study_answer', { id, person_id: personId, question_id: question.id, category: question.category, day, result, created_at: stamp, updated_at: stamp })
    return { id, questionId: question.id, day, before, state }
  })
}

/** Changes the result of the answer just given ("I guessed"), counted from the state before it. */
export async function changeStudyAnswer(db: Executor, personId: string, answer: RecordedAnswer, result: StudyResult, now: () => string = nowIso): Promise<RecordedAnswer> {
  return withTransaction(db, async (tx) => {
    const stamp = now()
    const done = await tx.run('UPDATE study_answer SET result = ?, updated_at = ? WHERE id = ? AND person_id = ?', [result, stamp, answer.id, personId])
    if (done.changes === 0) throw new NotFoundError('study_answer', answer.id)
    const state = applyAnswer(answer.questionId, answer.before, result, answer.day)
    await writeState(tx, personId, state, stamp)
    return { ...answer, state }
  })
}

/** Takes a question out of the study, or brings it back with the progress it had. */
export async function setStudyHidden(db: Executor, personId: string, questionId: string, hidden: boolean, today: Ymd, now: () => string = nowIso): Promise<StudyState> {
  return withTransaction(db, async (tx) => {
    const current = await readState(tx, personId, questionId)
    const state: StudyState = { ...(current ?? { questionId, step: 0, due: today, first: today, last: today, asked: 0, right: 0 }), hidden }
    await writeState(tx, personId, state, now())
    return state
  })
}

/** Creates an own question, or changes the one with `id`. Its progress stays. */
export async function saveOwnQuestion(db: Executor, personId: string, input: OwnQuestionInput, now: () => string = nowIso): Promise<StudyQuestion> {
  const data = validateWith(ownQuestionInputSchema, input, 'question')
  const stamp = now()
  const text = { category: data.category, prompt: data.prompt, answer: data.answer, wrong_json: JSON.stringify(data.wrong), explanation: data.explanation || null, reference: data.reference || null }
  if (data.id) {
    const done = await db.run('UPDATE study_question SET category = ?, prompt = ?, answer = ?, wrong_json = ?, explanation = ?, reference = ?, updated_at = ? WHERE id = ? AND person_id = ?', [
      text.category,
      text.prompt,
      text.answer,
      text.wrong_json,
      text.explanation,
      text.reference,
      stamp,
      data.id,
      personId,
    ])
    if (done.changes === 0) throw new NotFoundError('study_question', data.id)
  }
  const id = data.id ?? newId()
  if (!data.id) await insertRow(db, 'study_question', { id, person_id: personId, ...text, created_at: stamp, updated_at: stamp })
  return { id, category: data.category, prompt: data.prompt, answer: data.answer, wrong: data.wrong, explanation: text.explanation, reference: text.reference, figure: null, own: true }
}

/** What a deleted own question leaves behind, for Undo. */
export interface DeletedQuestion {
  question: StudyQuestionRow
  progress: StudyProgressRow | null
}

/** Deletes an own question and its progress. The answers already given stay in the charts. */
export async function deleteOwnQuestion(db: Executor, personId: string, id: string): Promise<DeletedQuestion> {
  return withTransaction(db, async (tx) => {
    const [question] = await tx.query<StudyQuestionRow>('SELECT * FROM study_question WHERE id = ? AND person_id = ?', [id, personId])
    if (!question) throw new NotFoundError('study_question', id)
    const [progress] = await tx.query<StudyProgressRow>('SELECT * FROM study_progress WHERE question_id = ? AND person_id = ?', [id, personId])
    await tx.run('DELETE FROM study_progress WHERE question_id = ? AND person_id = ?', [id, personId])
    await tx.run('DELETE FROM study_question WHERE id = ?', [id])
    return { question, progress: progress ?? null }
  })
}

export async function restoreOwnQuestion(db: Executor, deleted: DeletedQuestion): Promise<void> {
  await withTransaction(db, async (tx) => {
    await insertRow(tx, 'study_question', { ...deleted.question })
    if (deleted.progress) await insertRow(tx, 'study_progress', { ...deleted.progress })
  })
}

export const studyRepo = {
  questions: listOwnQuestions,
  states: listStudyStates,
  answers: listStudyAnswers,
  record: recordStudyAnswer,
  change: changeStudyAnswer,
  setHidden: setStudyHidden,
  save: saveOwnQuestion,
  delete: deleteOwnQuestion,
  restore: restoreOwnQuestion,
}
