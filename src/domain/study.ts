/**
 * Exam study (owner's plan, section 6.8): the questions and the rules for asking them again. Pure functions; days
 * are ship's dates.
 *
 * How often a question returns depends on its step: the number of right answers in a row given on the day it was
 * due or later. A right answer moves it up one step, a wrong one puts it back to step 0. A guess that was right
 * changes nothing: the question returns after the same number of days as before.
 */
import type { Ymd } from './types'
import { addDaysYmd } from './ymd'

export const STUDY_CATEGORIES = ['navigation', 'colregs', 'stability', 'cargo', 'meteorology', 'gmdss'] as const
export type StudyCategory = (typeof STUDY_CATEGORIES)[number]

export const isStudyCategory = (value: unknown): value is StudyCategory => (STUDY_CATEGORIES as readonly unknown[]).includes(value)

/** `right` and `wrong` as answered; `guessed`: right, but the officer says it was a guess. */
export const STUDY_RESULTS = ['right', 'guessed', 'wrong'] as const
export type StudyResult = (typeof STUDY_RESULTS)[number]

export type LightColour = 'red' | 'white' | 'green' | 'yellow'
export type DayShape = 'ball' | 'diamond' | 'cylinder' | 'cone-up' | 'cone-down'

/** A small drawing that belongs to a question. `alt` says what is seen, never what it means. */
export type StudyFigure =
  /** Lights at night. x runs left to right from −3 to 3, y upwards from 0 to 6. */
  | { kind: 'lights'; lights: readonly { x: number; y: number; colour: LightColour }[]; alt: string }
  /** Black shapes by day, from the top down. */
  | { kind: 'shapes'; shapes: readonly DayShape[]; alt: string }

export interface StudyQuestion {
  /** 'col-012' for the app's own questions; a UUID for the officer's. */
  id: string
  category: StudyCategory
  prompt: string
  answer: string
  /** Wrong choices; none = a card the officer checks for themselves. */
  wrong: readonly string[]
  explanation: string | null
  /** Where the rule stands ("COLREGs Rule 13"). */
  reference: string | null
  figure: StudyFigure | null
  /** Written by the officer. */
  own: boolean
}

/** Days until a question returns, by step. Step 0 is also "the day after a wrong answer". */
export const STUDY_INTERVALS = [1, 2, 5, 10, 21, 45, 90, 180] as const
export const MAX_STEP = STUDY_INTERVALS.length - 1
/** From this many right answers in a row a question counts as known. */
export const KNOWN_STEP = 4
/** The longest session; the rest of the day's questions follow in the next one. */
export const SESSION_SIZE = 20
export const NEW_PER_DAY_OPTIONS = [0, 5, 10, 20, 30] as const

export interface StudyState {
  questionId: string
  step: number
  /** The day the question returns. */
  due: Ymd
  /** The day it was first asked. */
  first: Ymd
  /** The day it was last asked. */
  last: Ymd
  asked: number
  right: number
  /** Taken out by the officer: never asked again until they bring it back. */
  hidden: boolean
}

const clampStep = (step: number): number => Math.max(0, Math.min(MAX_STEP, Math.trunc(step) || 0))

export function daysUntilReturn(step: number): number {
  return STUDY_INTERVALS[clampStep(step)] ?? 1
}

/**
 * The state after an answer. A question practised before it is due keeps its place when the answer is right
 * (otherwise a day of practice would hide it for months), and goes back to step 0 when it is wrong.
 */
export function applyAnswer(questionId: string, state: StudyState | null, result: StudyResult, day: Ymd): StudyState {
  const early = state !== null && state.asked > 0 && day < state.due
  const step = state ? clampStep(state.step) : 0
  const next = result === 'wrong' ? 0 : result === 'right' && !early ? clampStep(step + 1) : step
  const keep = early && result !== 'wrong'
  return {
    questionId,
    step: next,
    due: keep ? state.due : (addDaysYmd(day, daysUntilReturn(next)) ?? day),
    first: state && state.asked > 0 ? state.first : day,
    last: day,
    asked: (state?.asked ?? 0) + 1,
    right: (state?.right ?? 0) + (result === 'wrong' ? 0 : 1),
    hidden: state?.hidden ?? false,
  }
}

export type Mastery = 'new' | 'learning' | 'known'

export function masteryOf(state: StudyState | null | undefined): Mastery {
  if (!state || state.asked === 0) return 'new'
  return state.step >= KNOWN_STEP ? 'known' : 'learning'
}

/** Often wrong: asked three times or more and wrong in at least one of three, and not known by now. */
export function isWeak(state: StudyState | null | undefined): boolean {
  return Boolean(state && state.asked >= 3 && (state.asked - state.right) * 3 >= state.asked && masteryOf(state) !== 'known')
}

/** A small seeded generator, so a list keeps its order while a screen is open and tests can repeat it. */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const list = [...items]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[list[i], list[j]] = [list[j]!, list[i]!]
  }
  return list
}

/** Takes one question of each subject in turn, so a day mixes the subjects. */
function takeTurns(questions: readonly StudyQuestion[]): StudyQuestion[] {
  const piles = STUDY_CATEGORIES.map((c) => questions.filter((q) => q.category === c))
  const out: StudyQuestion[] = []
  for (let i = 0; out.length < questions.length; i++) for (const pile of piles) if (pile[i]) out.push(pile[i]!)
  return out
}

export type StudyStates = ReadonlyMap<string, StudyState>

export interface TodayPlan {
  /** Questions that return today or are late, the longest wait first. */
  due: StudyQuestion[]
  /** Questions never asked, up to the daily number, the officer's own first. */
  fresh: StudyQuestion[]
  /** New questions already asked today. */
  startedToday: number
  /** The next day a question returns, when nothing is left today. */
  nextDue: Ymd | null
}

/** What there is to do today. */
export function planToday(questions: readonly StudyQuestion[], states: StudyStates, today: Ymd, newPerDay: number): TodayPlan {
  const due: StudyQuestion[] = []
  const unseen: StudyQuestion[] = []
  let startedToday = 0
  let nextDue: Ymd | null = null
  for (const question of questions) {
    const state = states.get(question.id)
    if (state && state.asked > 0 && state.first === today) startedToday += 1
    if (state?.hidden) continue
    if (!state || state.asked === 0) unseen.push(question)
    else if (state.due <= today) due.push(question)
    else if (nextDue === null || state.due < nextDue) nextDue = state.due
  }
  const wait = (q: StudyQuestion): string => states.get(q.id)!.due
  due.sort((a, b) => wait(a).localeCompare(wait(b)))
  const room = Math.max(0, newPerDay - startedToday)
  const fresh = [...takeTurns(unseen.filter((q) => q.own)), ...takeTurns(unseen.filter((q) => !q.own))].slice(0, room)
  return { due, fresh, startedToday, nextDue }
}

/** The questions of one session: repeats first, then new ones, at most `SESSION_SIZE`. */
export function sessionToday(plan: TodayPlan, seed: number): StudyQuestion[] {
  const repeats = plan.due.slice(0, SESSION_SIZE)
  return [...shuffled(repeats, seededRandom(seed)), ...plan.fresh.slice(0, SESSION_SIZE - repeats.length)]
}

/** Practice of a chosen set: due first, then never asked, then the least sure. At most `SESSION_SIZE`. */
export function sessionPractice(questions: readonly StudyQuestion[], states: StudyStates, today: Ymd, seed: number): StudyQuestion[] {
  const rank = (q: StudyQuestion): number => {
    const state = states.get(q.id)
    if (!state || state.asked === 0) return 1
    return state.due <= today ? 0 : 2 + clampStep(state.step)
  }
  const pool = shuffled(questions.filter((q) => !states.get(q.id)?.hidden), seededRandom(seed))
  return pool.sort((a, b) => rank(a) - rank(b)).slice(0, SESSION_SIZE)
}

const NUMBER = /^[^\d−-]*(-|−)?(\d+(?:[.,]\d+)?)/

/** The choices as shown: figures from small to large, anything else shuffled. */
export function choicesOf(question: StudyQuestion, seed: number): string[] {
  const all = [question.answer, ...question.wrong]
  const units = new Set(all.map((c) => c.replace(/[\d.,\s−-]/g, '')))
  const values = all.map((c) => {
    const m = NUMBER.exec(c)
    return m ? Number(m[2]!.replace(',', '')) * (m[1] ? -1 : 1) : NaN
  })
  if (units.size === 1 && values.every(Number.isFinite)) return all.map((c, i) => [values[i]!, c] as const).sort((a, b) => a[0] - b[0]).map(([, c]) => c)
  let hash = seed >>> 0
  for (let i = 0; i < question.id.length; i++) hash = (Math.imul(hash, 31) + question.id.charCodeAt(i)) >>> 0
  return shuffled(all, seededRandom(hash))
}

export interface StudyAnswerLine {
  category: StudyCategory
  day: Ymd
  result: StudyResult
}

export interface DayTotal {
  day: Ymd
  right: number
  wrong: number
}

/** First answers per day, for `days` days up to today. A right guess counts as right. */
export function dayTotals(answers: readonly StudyAnswerLine[], today: Ymd, days: number): DayTotal[] {
  const totals = new Map<Ymd, DayTotal>()
  for (let i = days - 1; i >= 0; i--) {
    const day = addDaysYmd(today, -i)
    if (day) totals.set(day, { day, right: 0, wrong: 0 })
  }
  for (const a of answers) {
    const total = totals.get(a.day)
    if (total) total[a.result === 'wrong' ? 'wrong' : 'right'] += 1
  }
  return [...totals.values()]
}

export interface CategoryTotal {
  category: StudyCategory
  known: number
  learning: number
  fresh: number
  total: number
  /** Answers since `since`, and how many were right. */
  answered: number
  right: number
}

export function categoryTotals(questions: readonly StudyQuestion[], states: StudyStates, answers: readonly StudyAnswerLine[], since: Ymd): CategoryTotal[] {
  return STUDY_CATEGORIES.map((category) => {
    const line: CategoryTotal = { category, known: 0, learning: 0, fresh: 0, total: 0, answered: 0, right: 0 }
    for (const q of questions) {
      const state = states.get(q.id)
      if (q.category !== category || state?.hidden) continue
      line.total += 1
      const m = masteryOf(state)
      line[m === 'new' ? 'fresh' : m] += 1
    }
    for (const a of answers) {
      if (a.category !== category || a.day < since) continue
      line.answered += 1
      if (a.result !== 'wrong') line.right += 1
    }
    return line
  })
}
