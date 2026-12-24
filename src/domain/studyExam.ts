/**
 * The mock exam (owner's request, 24 Dec 2026): a timed paper from the question bank, marked when it is handed in.
 * Pure functions; times are epoch milliseconds, days are ship's dates.
 *
 * The time runs by the clock, not by the app: a paper that is left open goes on, and one whose time has passed is
 * marked as it stood. A mock exam never changes when a question returns in the daily study.
 */
import { type StudyCategory, type StudyQuestion, type StudyStates, STUDY_CATEGORIES, seededRandom, shuffled } from './study'
import type { Ymd } from './types'

export const EXAM_KINDS = ['full', 'short', 'subject'] as const
export type ExamKind = (typeof EXAM_KINDS)[number]

/** Questions of a paper. Full and short papers take the same number from each subject. */
export const EXAM_SIZE: Record<ExamKind, number> = { full: 60, short: 30, subject: 20 }
/** A minute and a half for each question. */
export const MINUTES_PER_QUESTION = 1.5
/** Per cent of right answers that pass. The officer chooses; none of these is an official figure. */
export const PASS_MARK_OPTIONS = [60, 70, 75, 80] as const
export const DEFAULT_PASS_MARK = 70
const MS_PER_MINUTE = 60_000

export interface ExamItem {
  questionId: string
  category: StudyCategory
  /** The choice as it was worded; null = not answered. */
  picked: string | null
  /** "Look at this again". */
  marked: boolean
  /** Set when the paper is marked. */
  right: boolean | null
}

export interface StudyExam {
  id: string
  kind: ExamKind
  /** The subject of a `subject` paper. */
  category: StudyCategory | null
  /** Fixes the order of the choices for this paper. */
  seed: number
  passMark: number
  minutes: number
  /** The ship's date on which it was started. */
  day: Ymd
  startedAt: number
  /** Null while it runs. */
  finishedAt: number | null
  items: readonly ExamItem[]
}

/** Questions that can stand in an exam: those with choices that the officer has not taken out. */
export function examPool(questions: readonly StudyQuestion[], states: StudyStates): StudyQuestion[] {
  return questions.filter((q) => q.wrong.length > 0 && !states.get(q.id)?.hidden)
}

/**
 * The questions of a new paper, subject by subject. Within a subject those that were never in an exam come first,
 * then those whose last exam is longest ago, so a series of papers works through the whole bank. A subject with too
 * few questions gives what it has.
 */
export function composeExam(pool: readonly StudyQuestion[], kind: ExamKind, category: StudyCategory | null, earlier: readonly StudyExam[], seed: number): StudyQuestion[] {
  const lastUsed = new Map<string, number>()
  for (const exam of earlier) for (const item of exam.items) lastUsed.set(item.questionId, Math.max(exam.startedAt, lastUsed.get(item.questionId) ?? 0))
  const subjects = kind === 'subject' ? STUDY_CATEGORIES.filter((c) => c === category) : STUDY_CATEGORIES
  const each = subjects.length === 0 ? 0 : EXAM_SIZE[kind] / subjects.length
  const random = seededRandom(seed)
  return subjects.flatMap((subject) => {
    const mixed = shuffled(
      pool.filter((q) => q.category === subject),
      random,
    )
    const chosen = mixed.sort((a, b) => (lastUsed.get(a.id) ?? 0) - (lastUsed.get(b.id) ?? 0)).slice(0, each)
    return shuffled(chosen, random)
  })
}

export const examMinutes = (questions: number): number => Math.ceil(questions * MINUTES_PER_QUESTION)

export const emptyItems = (questions: readonly StudyQuestion[]): ExamItem[] => questions.map((q) => ({ questionId: q.id, category: q.category, picked: null, marked: false, right: null }))

export const examEnd = (exam: Pick<StudyExam, 'startedAt' | 'minutes'>): number => exam.startedAt + exam.minutes * MS_PER_MINUTE

/** Time left, never more than the whole time (a clock that was set back gives no extra). */
export function examTimeLeft(exam: Pick<StudyExam, 'startedAt' | 'minutes'>, now: number): number {
  return Math.max(0, Math.min(exam.minutes * MS_PER_MINUTE, examEnd(exam) - now))
}

/**
 * Marks the paper. Not answered is not right. A question that no longer exists (an own one, deleted meanwhile) is
 * left out of the paper.
 */
export function markExam(exam: StudyExam, questions: ReadonlyMap<string, StudyQuestion>, at: number): StudyExam {
  const items = exam.items.flatMap((item) => {
    const question = questions.get(item.questionId)
    return question ? [{ ...item, right: item.picked !== null && item.picked === question.answer }] : []
  })
  return { ...exam, items, finishedAt: Math.max(exam.startedAt, Math.min(at, examEnd(exam))) }
}

export interface ExamPart {
  category: StudyCategory
  right: number
  wrong: number
  /** Not answered. */
  open: number
  total: number
}

export interface ExamScore {
  right: number
  wrong: number
  open: number
  total: number
  /** Whole per cent, rounded down, so 69.9 % never reads as a pass at 70. */
  percent: number
  passed: boolean
  usedMinutes: number
  /** It was handed in by the clock. */
  timeUp: boolean
  parts: ExamPart[]
}

export function examScore(exam: StudyExam): ExamScore {
  const parts = STUDY_CATEGORIES.flatMap((category) => {
    const items = exam.items.filter((i) => i.category === category)
    if (items.length === 0) return []
    const right = items.filter((i) => i.right).length
    const open = items.filter((i) => i.picked === null).length
    return [{ category, right, open, wrong: items.length - right - open, total: items.length }]
  })
  const sum = (key: 'right' | 'wrong' | 'open'): number => parts.reduce((n, p) => n + p[key], 0)
  const total = exam.items.length
  const percent = total === 0 ? 0 : Math.floor((sum('right') * 100) / total)
  const finished = exam.finishedAt ?? exam.startedAt
  return {
    right: sum('right'),
    wrong: sum('wrong'),
    open: sum('open'),
    total,
    percent,
    passed: total > 0 && percent >= exam.passMark,
    usedMinutes: Math.min(exam.minutes, Math.ceil((finished - exam.startedAt) / MS_PER_MINUTE)),
    timeUp: exam.finishedAt !== null && exam.finishedAt >= examEnd(exam),
    parts,
  }
}

export const runningExam = (exams: readonly StudyExam[]): StudyExam | null => exams.find((e) => e.finishedAt === null) ?? null
