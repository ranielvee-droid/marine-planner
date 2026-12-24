import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { CloudSun, Compass, Container, RadioTower, Sailboat, Scale, type LucideIcon } from '@/design/icons'
import { type StudyCategory, type StudyState, masteryOf } from '@/domain/study'
import type { StudyExam } from '@/domain/studyExam'
import type { Ymd } from '@/domain/types'
import { formatYmd } from '@/lib/dates'

export const CATEGORY_ICONS: Record<StudyCategory, LucideIcon> = {
  navigation: Compass,
  colregs: Sailboat,
  stability: Scale,
  cargo: Container,
  meteorology: CloudSun,
  gmdss: RadioTower,
}

export const MASTERY_FILL = { known: 'bg-chart-strong', learning: 'bg-chart-soft', fresh: 'bg-progress-track' } as const

/** The top of the chart's scale: 5, 10, 20, 30, 40… above the highest day. */
export function scaleTop(highest: number): number {
  return highest <= 5 ? 5 : Math.ceil(highest / 10) * 10
}

/** Where a question stands, in words: "Known, returns 26 Dec 2026". */
export function useStateText(today: Ymd): (state: StudyState | null | undefined) => string {
  const { t, i18n } = useTranslation('study')
  return useCallback(
    (state) => {
      if (state?.hidden) return t('state.hidden')
      const mastery = masteryOf(state)
      if (!state || mastery === 'new') return t('state.new')
      return state.due <= today ? t(`state.${mastery}Today`) : t(`state.${mastery}`, { date: formatYmd(state.due, i18n.language) })
    },
    [t, i18n.language, today],
  )
}

/** Numbers in bold text stay as bold as the words around them. */
export const EVEN_FIGURES = '[&_.numerals]:[font-weight:inherit]'

/** A phone held sideways: the choices stand two by two. */
export const CHOICES_TWO_COLUMNS = '[@media(min-width:600px)_and_(max-height:499px)]:grid [@media(min-width:600px)_and_(max-height:499px)]:grid-cols-2'

/**
 * The buttons under a question. Phones: at the bottom edge, for the thumb. Tablets: right under the question.
 * Reversed, so the main button stands on the right.
 */
export const ACTION_BAR =
  'sticky bottom-0 z-10 -mx-4 mt-auto flex flex-row-reverse flex-wrap items-center justify-start gap-3 border-t border-divider bg-bg px-4 py-3 medium:-mx-6 medium:px-6 [@media(min-width:600px)_and_(min-height:500px)]:static [@media(min-width:600px)_and_(min-height:500px)]:order-1 [@media(min-width:600px)_and_(min-height:500px)]:mx-0 [@media(min-width:600px)_and_(min-height:500px)]:mt-0 [@media(min-width:600px)_and_(min-height:500px)]:border-t-0 [@media(min-width:600px)_and_(min-height:500px)]:px-0 [@media(min-width:600px)_and_(min-height:500px)]:py-1'

/** Time left as h:mm:ss, or m:ss in the last hour. A second that has begun still counts. */
export function clockText(ms: number): string {
  const seconds = Math.ceil(Math.max(0, ms) / 1000)
  const two = (n: number): string => String(n).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds % 60)}` : `${minutes}:${two(seconds % 60)}`
}

/** What an exam is called: "Full exam", or the subject of a one-subject exam. */
export function useExamName(): (exam: Pick<StudyExam, 'kind' | 'category'>) => string {
  const { t } = useTranslation('study')
  return useCallback(({ kind, category }) => (kind === 'subject' && category ? t('exam.nameSubject', { subject: t(`category.${category}`) }) : t(`exam.name.${kind}`)), [t])
}
