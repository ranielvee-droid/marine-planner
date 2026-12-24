/** Answers of the COLREGs picture quiz (schema v10). What they mean is `domain/colregs/quiz.ts`. */
import { type QuizAnswerLine, isQuizTopic } from '@/domain/colregs/quiz'
import { newId, nowIso } from '@/domain/ids'
import type { ColregsAnswerRow } from '@/domain/types'
import { type Executor, insertRow } from './_shared'

/** Every answer, the oldest first. A row of a topic this version does not know is left alone and not counted. */
export async function listQuizAnswers(db: Executor, personId: string): Promise<QuizAnswerLine[]> {
  const rows = await db.query<ColregsAnswerRow>('SELECT * FROM colregs_answer WHERE person_id = ? ORDER BY created_at, rowid', [personId])
  return rows.flatMap((r) => (isQuizTopic(r.topic) ? [{ topic: r.topic, item: r.item, right: r.was_right === 1, day: r.day }] : []))
}

export async function addQuizAnswer(db: Executor, personId: string, answer: QuizAnswerLine, now: () => string = nowIso): Promise<void> {
  const stamp = now()
  await insertRow(db, 'colregs_answer', { id: newId(), person_id: personId, day: answer.day, topic: answer.topic, item: answer.item, was_right: answer.right ? 1 : 0, created_at: stamp, updated_at: stamp })
}

export const colregsQuizRepo = { list: listQuizAnswers, add: addQuizAnswer }
