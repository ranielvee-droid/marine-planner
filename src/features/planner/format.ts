import { useTranslation } from 'react-i18next'

import { formatYmdDisplay } from '@/design/dates'
import { formatTimeOfDay, localParts, type Span } from '@/domain/jobOrders'
import type { ShipMoment } from '@/domain/types'

/** "3 h", "2 d", "45 min". */
export function useSpanText(): (span: Span) => string {
  const { t } = useTranslation('planner')
  return (span) => t(`span.${span.unit}`, { count: span.count })
}

/** "14 Dec 2026, 14:00" on today's ship clock; a whole-day moment is its date alone. */
export function momentText(moment: ShipMoment, offsetMinutes: number, language: string): string {
  const local = localParts(moment, offsetMinutes)
  const date = formatYmdDisplay(local.date, language)
  return local.minutes === null ? date : `${date}, ${formatTimeOfDay(local.minutes)}`
}
