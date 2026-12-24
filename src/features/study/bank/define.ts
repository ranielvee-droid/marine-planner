import type { StudyCategory, StudyFigure, StudyQuestion } from '@/domain/study'

/** id, question, right answer, wrong answers, explanation, where the rule stands, drawing. */
export type Line = readonly [id: string, prompt: string, answer: string, wrong: readonly [string, string, string], explanation: string, reference?: string | null, figure?: StudyFigure]

/**
 * The app's own questions. Every sentence is written for this app: nothing is copied from the Rules, a code, a
 * textbook or an examination. An id is never used again for another question, because the officer's progress
 * hangs on it.
 */
export function defineBank(category: StudyCategory, lines: readonly Line[]): StudyQuestion[] {
  return lines.map(([id, prompt, answer, wrong, explanation, reference = null, figure]) => ({ id, category, prompt, answer, wrong, explanation, reference, figure: figure ?? null, own: false }))
}
