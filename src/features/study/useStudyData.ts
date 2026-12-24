import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useDb, useRepos } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import type { DeletedQuestion, OwnQuestionInput, RecordedAnswer } from '@/data/repositories'
import type { StudyAnswerLine, StudyQuestion, StudyResult, StudyState } from '@/domain/study'
import type { Person, Ymd } from '@/domain/types'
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
        const [bank, own, states, answers] = await Promise.all([
          loadBank(),
          person ? repos.study.questions(db, person.id) : [],
          person ? repos.study.states(db, person.id) : [],
          person ? repos.study.answers(db, person.id, addDaysYmd(today, 1 - ANSWER_DAYS) ?? today) : [],
        ])
        if (!alive) return
        owner.current = person?.id ?? null
        setLoad({ state: 'ready', data: { person, questions: [...own, ...bank], states: new Map(states.map((s) => [s.questionId, s])), answers } })
      } catch (err) {
        reportError(err, { source: 'study.load' })
        if (alive) setLoad({ state: 'error' })
      }
    })()
    return () => {
      alive = false
    }
  }, [db, repos, today, version])

  const update = useCallback((change: (data: StudyData) => Partial<StudyData>) => {
    setLoad((prev) => (prev.state === 'ready' ? { state: 'ready', data: { ...prev.data, ...change(prev.data) } } : prev))
  }, [])
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  return useMemo(() => {
    const me = (): string => {
      if (!owner.current) throw new Error('No person to study for')
      return owner.current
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
    }
  }, [load, reload, db, repos, today, update])
}
