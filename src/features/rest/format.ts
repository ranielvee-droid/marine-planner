import { useTranslation } from 'react-i18next'

import { NBSP, formatYmdDisplay, longMonthNames, shortMonthNames } from '@/design/dates'
import type { RestRule } from '@/domain/restHours'
import { formatTimeOfDay } from '@/domain/jobOrders'
import type { Ymd } from '@/domain/types'
import { parseYmd } from '@/domain/ymd'

import { type Month, type RestNow, type RestNowState, shipClock } from './model'

/** "10 h 30 min", "14 h", "45 min"; no break inside. */
export function useHours(): (minutes: number) => string {
  const { t } = useTranslation('rest')
  return (minutes) => {
    const h = Math.floor(minutes / 60)
    const m = Math.floor(minutes % 60)
    if (h === 0 && m > 0) return t('units.min', { m })
    return m === 0 ? t('units.h', { h }) : t('units.hm', { h, m })
  }
}

function weekday(day: Ymd, language: string, style: 'short' | 'long'): string {
  const date = new Date(`${day}T00:00:00Z`)
  try {
    return new Intl.DateTimeFormat(language, { weekday: style, timeZone: 'UTC' }).format(date).replace(/\.$/, '')
  } catch {
    return new Intl.DateTimeFormat('en', { weekday: style, timeZone: 'UTC' }).format(date)
  }
}

/** "Thu 24": a day in a list under its month. */
export function dayName(day: Ymd, language: string): string {
  return `${weekday(day, language, 'short')}${NBSP}${parseYmd(day)?.day ?? ''}`
}

/** "Thursday 24 December 2026". */
export function longDay(day: Ymd, language: string): string {
  const p = parseYmd(day)
  return p ? `${weekday(day, language, 'long')} ${p.day}${NBSP}${longMonthNames(language)[p.month - 1] ?? ''} ${p.year}` : day
}

export function monthName(month: Month, language: string): string {
  const [year, m] = month.split('-').map(Number)
  return `${longMonthNames(language)[(m ?? 1) - 1] ?? ''}${NBSP}${year}`
}

export function clockText(minute: number, offsetMinutes: number): string {
  return formatTimeOfDay(shipClock(minute, offsetMinutes).minutes)
}

/** "Thu 24 Dec, 18:00" on the ship's clock. */
export function momentLabel(minute: number, offsetMinutes: number, language: string): string {
  const { day, minutes } = shipClock(minute, offsetMinutes)
  const p = parseYmd(day)
  const date = p ? `${weekday(day, language, 'short')}${NBSP}${p.day}${NBSP}${shortMonthNames(language)[p.month - 1] ?? ''}` : formatYmdDisplay(day, language)
  return `${date}, ${formatTimeOfDay(minutes)}`
}

/** What a rule asks, as the end of a sentence: "less than 10 h of rest in 24 h". */
export function useBreachText(): (rule: RestRule) => string {
  const { t } = useTranslation('rest')
  return (rule) => t(`broken.${rule}`)
}

/** Rest hours in one line, for a row that opens the screen. */
export function useNowLine(): (view: { status: RestNow; state: RestNowState; now: number; offsetMinutes: number }) => string {
  const { t } = useTranslation('rest')
  return ({ status: { stop }, state, now, offsetMinutes }) => {
    if (state === 'start') return t('line.start')
    if (stop.state === 'unknown') return t('line.unknown')
    if (stop.state === 'breached' || stop.at <= now) return t('line.now')
    return t(shipClock(stop.at, offsetMinutes).day === shipClock(now, offsetMinutes).day ? 'line.stopBy' : 'line.stopByTomorrow', { time: clockText(stop.at, offsetMinutes) })
  }
}
