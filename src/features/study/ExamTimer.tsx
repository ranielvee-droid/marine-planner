import { useTranslation } from 'react-i18next'

import { StatusChip } from '@/design/components'
import { cn } from '@/design/cn'
import { Timer } from '@/design/icons'
import type { StudyExam } from '@/domain/studyExam'

import { clockText } from './format'
import { useTimeLeft } from './useExamClock'

const MINUTE = 60_000
/** From here on the time stands on the amber of "due". */
const LAST_MINUTES = 5
const SPOKEN_AT = [10, 5, 1] as const

export interface ExamTimerProps {
  exam: StudyExam
  /** `chip`: one line for a phone. `panel`: the large figure at the head of the overview. */
  as: 'chip' | 'panel'
  /** Of the chip. */
  size?: 'md' | 'lg'
  className?: string
}

/** The time left. Only this part of the screen renders each second. */
export function ExamTimer({ exam, as, size = 'lg', className }: ExamTimerProps) {
  const { t } = useTranslation('study')
  const left = useTimeLeft(exam)
  const last = left <= LAST_MINUTES * MINUTE
  const time = clockText(left)
  if (as === 'chip') {
    return <StatusChip kind={last ? 'due' : 'neutral'} icon={Timer} size={size} label={t(last ? 'exam.onlyLeft' : 'exam.left', { time })} role="timer" className={cn('numerals [font-weight:var(--font-weight-strong)]', className)} data-testid="exam-timer" data-last={last} />
  }
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-x-3 gap-y-1', className)}>
      <div role="timer" aria-label={t('exam.left', { time })} className="flex flex-col-reverse" data-testid="exam-timer" data-last={last}>
        <span aria-hidden className="text-label text-text-muted">
          {t('exam.timeLeft')}
        </span>
        <span aria-hidden className="numerals-display text-numeral-l text-numeral-fg">
          {time}
        </span>
      </div>
      {last ? <StatusChip kind="due" label={t('exam.lastMinutes', { count: LAST_MINUTES })} /> : null}
    </div>
  )
}

/** Says the time at 10, 5 and 1 minutes for screen readers; the figure itself changes too often to be read out. */
export function ExamTimeSpoken({ exam }: { exam: StudyExam }) {
  const { t } = useTranslation('study')
  const left = useTimeLeft(exam)
  const mark = [...SPOKEN_AT].reverse().find((m) => left < m * MINUTE)
  return (
    <p className="visually-hidden" aria-live="polite">
      {mark ? t('exam.spokenLeft', { count: mark }) : ''}
    </p>
  )
}
