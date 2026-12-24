import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useDb, useRepos } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import type { QuizAnswerLine } from '@/domain/colregs/quiz'
import type { Person } from '@/domain/types'

export type QuizLoad = { state: 'loading' } | { state: 'error' } | { state: 'ready'; person: Person | null; answers: readonly QuizAnswerLine[] }

export interface QuizApi {
  load: QuizLoad
  reload: () => void
  record: (answer: QuizAnswerLine) => Promise<void>
}

/** Every answer of the picture quiz so far, and the way to add one. */
export function useQuizData(): QuizApi {
  const db = useDb()
  const repos = useRepos()
  const [version, setVersion] = useState(0)
  const [load, setLoad] = useState<QuizLoad>({ state: 'loading' })
  const owner = useRef<string | null>(null)
  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const person = await repos.persons.first(db)
        const answers = person ? await repos.colregsQuiz.list(db, person.id) : []
        if (!alive) return
        owner.current = person?.id ?? null
        setLoad({ state: 'ready', person, answers })
      } catch (err) {
        reportError(err, { source: 'colregs.load' })
        if (alive) setLoad({ state: 'error' })
      }
    })()
    return () => {
      alive = false
    }
  }, [db, repos, version])
  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const record = useCallback(
    async (answer: QuizAnswerLine) => {
      if (!owner.current) throw new Error('No person to keep the answer for')
      await repos.colregsQuiz.add(db, owner.current, answer)
      setLoad((prev) => (prev.state === 'ready' ? { ...prev, answers: [...prev.answers, answer] } : prev))
    },
    [db, repos],
  )
  return useMemo(() => ({ load, reload, record }), [load, reload, record])
}
