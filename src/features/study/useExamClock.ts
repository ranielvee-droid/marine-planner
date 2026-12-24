import { useEffect, useEffectEvent, useState } from 'react'

import { type StudyExam, examTimeLeft } from '@/domain/studyExam'

type Timed = Pick<StudyExam, 'startedAt' | 'minutes'>

/** Milliseconds left, renewed each second while the page is seen. Use it in the smallest component that shows it. */
export function useTimeLeft(exam: Timed): number {
  const [left, setLeft] = useState(() => examTimeLeft(exam, Date.now()))
  const { startedAt, minutes } = exam
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const tick = (): void => {
      clearTimeout(timer)
      const now = examTimeLeft({ startedAt, minutes }, Date.now())
      setLeft(now)
      // On to the next whole second of the exam, so that no second is skipped or shown twice as long.
      if (now > 0 && document.visibilityState !== 'hidden') timer = setTimeout(tick, (now % 1000) + 10)
    }
    tick()
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [startedAt, minutes])
  return left
}

/** Calls `onTimeUp` once when the time has run out: at that moment, or when the app comes back after it. */
export function useTimeUp(exam: Timed, onTimeUp: () => void): void {
  const fire = useEffectEvent(onTimeUp)
  const { startedAt, minutes } = exam
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let done = false
    const check = (): void => {
      if (done) return
      clearTimeout(timer)
      const left = examTimeLeft({ startedAt, minutes }, Date.now())
      if (left > 0) {
        // Looked at again at least twice a minute, in case the clock of the device is set.
        timer = setTimeout(check, Math.min(left, 30_000) + 20)
        return
      }
      done = true
      fire()
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [startedAt, minutes])
}
