import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { CloudSun, Compass, Container, RadioTower, Sailboat, Scale, type LucideIcon } from '@/design/icons'
import { type StudyCategory, type StudyState, masteryOf } from '@/domain/study'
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
