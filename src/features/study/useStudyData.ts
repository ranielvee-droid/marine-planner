import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { useDb, useRepos } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import type { DeletedQuestion, OwnQuestionInput, RecordedAnswer } from '@/data/repositories'
import { NotFoundError } from '@/domain/errors'
import type { StudyAnswerLine, StudyCategory, StudyQuestion, StudyResult, StudyState } from '@/domain/study'
import { type ExamItem, type ExamKind, type StudyExam, composeExam, emptyItems, examEnd, examMinutes, examPool, markExam } from '@/domain/studyExam'
import type { Person, StudyExamRow, Ymd } from '@/domain/types'
import { addDaysYmd } from '@/domain/ymd'

import { loadBank } from './model'

/** Days of answers read for the figures and the chart. */
export const ANSWER_DAYS = 30

export interface StudyData {
  person: Person | null
  /** The officer's own questions first, then the app's. */
  questions: StudyQuestion[]
  states: ReadonlyMap<string, StudyState>
  answers: StudyAnswerLine[]
  /** Mock exams, the newest first; at most one of them still runs. */
  exams: StudyExam[]
}

export type StudyLoad = { state: 'loading' } | { state: 'error' } | { state: 'ready'; data: StudyData }

export interface StudyApi {
  load: StudyLoad
  reload: () => void
  record: (question: StudyQuestion, result: StudyResult, day: Ymd) => Promise<RecordedAnswer>
  /** Changes the answer just recorded ("I guessed"). */
  change: (question: StudyQuestion, answer: RecordedAnswer, result: StudyResult) => Promise<RecordedAnswer>
  setHidden: (questionId: string, hidden: boolean) => Promise<void>
  save: (input: OwnQuestionInput) => Promise<StudyQuestion>
  remove: (id: string) => Promise<DeletedQuestion>
  restore: (deleted: DeletedQuestion) => Promise<void>
  // Starting, handing in and deleting an exam leave the screen; the next one reads what is stored.
  /** Starts a mock exam; null when there is no question for it. While one runs, that one is returned. */
  startExam: (kind: ExamKind, category: StudyCategory | null, passMark: number) => Promise<StudyExam | null>
  /** Changes one question of the running exam on the screen at once, then stores the paper. */
  answerExam: (examId: string, index: number, change: Partial<Pick<ExamItem, 'picked' | 'marked'>>) => Promise<void>
  /** Marks the paper as it stands and stores the result. */
  handInExam: (examId: string) => Promise<StudyExam>
  removeExam: (examId: string) => Promise<StudyExamRow>
}

const byId = (questions: readonly StudyQuestion[]): ReadonlyMap<string, StudyQuestion> => new Map(questions.map((q) => [q.id, q]))

/** An exam whose time ran out while the app was closed is marked as it stood. */
async function settle(exams: StudyExam[], questions: readonly StudyQuestion[], store: (exam: StudyExam) => Promise<void>): Promise<StudyExam[]> {
  const late = exams.find((e) => e.finishedAt === null && examEnd(e) <= Date.now())
  if (!late) return exams
  const marked = markExam(late, byId(questions), examEnd(late))
  try {
    await store(marked)
  } catch (err) {
    // Home and the study screens read at the same time: another reader has marked it already, with the same result.
    if (!(err instanceof NotFoundError)) throw err
  }
  return exams.map((e) => (e.id === marked.id ? marked : e))
}

/** The questions, how far each has come, and the answers of the last 30 days, with the ways to change them. */
export function useStudyData(today: Ymd): StudyApi {
  const db = useDb()
  const repos = useRepos()
  const [version, setVersion] = useState(0)
  const [load, setLoad] = useState<StudyLoad>({ state: 'loading' })
  const owner = useRef<string | null>(null)

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const person = await repos.persons.first(db)
        const [bank, own, states, answers, stored] = await Promise.all([
          loadBank(),
          person ? repos.study.questions(db, person.id) : [],
          person ? repos.study.states(db, person.id) : [],
          person ? repos.study.answers(db, person.id, addDaysYmd(today, 1 - ANSWER_DAYS) ?? today) : [],
          person ? repos.studyExam.list(db, person.id) : [],
        ])
        const questions = [...own, ...bank]
        const exams = person ? await settle(stored, questions, (exam) => repos.studyExam.finish(db, person.id, exam)) : []
        if (!alive) return
        owner.current = person?.id ?? null
        setLoad({ state: 'ready', data: { person, questions, states: new Map(states.map((s) => [s.questionId, s])), answers, exams } })
      } catch (err) {
        reportError(err, { source: 'study.load' })
        if (alive) setLoad({ state: 'error' })
      }
    })()
    return () => {
      alive = false
    }
  }, [db, repos, today, version])

  // The latest data for the exam's calls: two quick taps must not write the paper of the first render twice.
  const latest = useRef<StudyData | null>(null)
  useLayoutEffect(() => {
    latest.current = load.state === 'ready' ? load.data : null
  }, [load])
  const writes = useRef<Promise<unknown>>(Promise.resolve())
  const update = useCallback((change: (data: StudyData) => Partial<StudyData>) => {
    setLoad((prev) => (prev.state === 'ready' ? { state: 'ready', data: { ...prev.data, ...change(prev.data) } } : prev))
  }, [])
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  return useMemo(() => {
    const me = (): string => {
      if (!owner.current) throw new Error('No person to study for')
      return owner.current
    }
    const examOf = (id: string): StudyExam => {
      const exam = latest.current?.exams.find((e) => e.id === id)
      if (!exam) throw new NotFoundError('study_exam', id)
      return exam
    }
    const withState = (data: StudyData, state: StudyState): StudyData['states'] => new Map(data.states).set(state.questionId, state)
    return {
      load,
      reload,
      record: async (question, result, day) => {
        const answer = await repos.study.record(db, me(), question, result, day)
        update((data) => ({ states: withState(data, answer.state), answers: [...data.answers, { category: question.category, day, result }] }))
        return answer
      },
      change: async (question, answer, result) => {
        const next = await repos.study.change(db, me(), answer, result)
        update((data) => ({ states: withState(data, next.state), answers: [...data.answers.slice(0, -1), { category: question.category, day: answer.day, result }] }))
        return next
      },
      setHidden: async (questionId, hidden) => {
        const state = await repos.study.setHidden(db, me(), questionId, hidden, today)
        update((data) => ({ states: withState(data, state) }))
      },
      save: async (input) => {
        const saved = await repos.study.save(db, me(), input)
        update((data) => ({ questions: input.id ? data.questions.map((q) => (q.id === saved.id ? saved : q)) : [...data.questions.filter((q) => q.own), saved, ...data.questions.filter((q) => !q.own)] }))
        return saved
      },
      remove: async (id) => {
        const deleted = await repos.study.delete(db, me(), id)
        update((data) => {
          const states = new Map(data.states)
          states.delete(id)
          return { questions: data.questions.filter((q) => q.id !== id), states }
        })
        return deleted
      },
      restore: async (deleted) => {
        await repos.study.restore(db, deleted)
        reload()
      },
      startExam: async (kind, category, passMark) => {
        const data = latest.current
        if (!data) return null
        const seed = Math.floor(Math.random() * 2 ** 31)
        const paper = composeExam(examPool(data.questions, data.states), kind, category, data.exams, seed)
        if (paper.length === 0) return null
        return repos.studyExam.start(db, me(), { kind, category, seed, passMark, minutes: examMinutes(paper.length), day: today, startedAt: Date.now(), items: emptyItems(paper) })
      },
      answerExam: async (examId, index, change) => {
        const items = examOf(examId).items.map((item, i) => (i === index ? { ...item, ...change } : item))
        const exams = latest.current!.exams.map((e) => (e.id === examId ? { ...e, items } : e))
        latest.current = { ...latest.current!, exams }
        update(() => ({ exams }))
        // One after the other, so an earlier paper never overwrites a later one.
        const write = writes.current.then(() => repos.studyExam.saveItems(db, me(), examId, items))
        writes.current = write.catch(() => undefined)
        await write
      },
      handInExam: async (examId) => {
        await writes.current
        const marked = markExam(examOf(examId), byId(latest.current?.questions ?? []), Date.now())
        await repos.studyExam.finish(db, me(), marked)
        return marked
      },
      removeExam: async (examId) => {
        await writes.current
        return repos.studyExam.delete(db, me(), examId)
      },
    }
  }, [load, reload, db, repos, today, update])
}
