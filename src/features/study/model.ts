import { type StudyCategory, type StudyQuestion, type StudyStates, isStudyCategory, isWeak } from '@/domain/study'

export const STUDY_BASE = '/study'
export const QUESTIONS_BASE = `${STUDY_BASE}/questions`

/** Which questions of the bank are shown or practised. */
export const QUESTION_FILTERS = ['all', 'weak', 'own', 'hidden'] as const
export type QuestionFilter = (typeof QUESTION_FILTERS)[number]

export interface Selection {
  category: StudyCategory | null
  filter: QuestionFilter
}

export function selectionFrom(params: URLSearchParams): Selection {
  const category = params.get('category')
  const filter = params.get('show')
  return { category: isStudyCategory(category) ? category : null, filter: (QUESTION_FILTERS as readonly (string | null)[]).includes(filter) ? (filter as QuestionFilter) : 'all' }
}

function query({ category, filter }: Partial<Selection>, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams(extra)
  if (category) params.set('category', category)
  if (filter && filter !== 'all') params.set('show', filter)
  const text = params.toString()
  return text ? `?${text}` : ''
}

export const questionsPath = (selection: Partial<Selection> = {}): string => `${QUESTIONS_BASE}${query(selection)}`
export const questionPath = (id: string, selection: Partial<Selection> = {}): string => `${QUESTIONS_BASE}/${encodeURIComponent(id)}${query(selection)}`
export const editPath = (id: string, selection: Partial<Selection> = {}): string => `${QUESTIONS_BASE}/${encodeURIComponent(id)}/edit${query(selection)}`
export const newQuestionPath = (selection: Partial<Selection> = {}): string => `${QUESTIONS_BASE}/new${query(selection)}`
export const SESSION_PATH = `${STUDY_BASE}/session`
/** Mock exams: the way in with the results, the paper being answered, and one result. */
export const EXAM_BASE = `${STUDY_BASE}/exam`
export const EXAM_RUN_PATH = `${EXAM_BASE}/run`
export const examPath = (id: string): string => `${EXAM_BASE}/${encodeURIComponent(id)}`
/** Practice of the questions that an exam did not have right. */
export const practiceExamPath = (id: string): string => `${SESSION_PATH}?practice=1&exam=${encodeURIComponent(id)}`
export const practicePath = (selection: Partial<Selection> = {}): string => `${SESSION_PATH}${query(selection, { practice: '1' })}`

/** The questions of a selection. Those taken out show only under their own filter. */
export function selectQuestions(questions: readonly StudyQuestion[], states: StudyStates, { category, filter }: Selection): StudyQuestion[] {
  return questions.filter((q) => {
    if (category && q.category !== category) return false
    const state = states.get(q.id)
    if (filter === 'hidden') return state?.hidden === true
    if (state?.hidden) return false
    return filter === 'all' || (filter === 'own' ? q.own : isWeak(state))
  })
}

/** Search in the question, its answer, its explanation and its reference; every word must be there. */
export function searchQuestions(questions: readonly StudyQuestion[], text: string): StudyQuestion[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return [...questions]
  return questions.filter((q) => {
    const all = `${q.prompt} ${q.answer} ${q.explanation ?? ''} ${q.reference ?? ''}`.toLowerCase()
    return words.every((w) => all.includes(w))
  })
}

let bank: Promise<readonly StudyQuestion[]> | null = null
/** The app's own questions, read once from the app's files (no network). */
export function loadBank(): Promise<readonly StudyQuestion[]> {
  bank ??= import('./bank').then(
    (m) => m.BANK,
    (err: unknown) => {
      bank = null
      throw err
    },
  )
  return bank
}
