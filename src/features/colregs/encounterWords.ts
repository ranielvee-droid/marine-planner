import type { TFunction } from 'i18next'

import type { EncounterKind, Role, Run, RunEvent, Situation } from '@/domain/colregs/encounter'
import type { SignalId } from '@/domain/colregs/signals'

type T = TFunction<'colregs'>

/** The own ship's part, as a key of `encounter.verdict`. */
export const verdictKey = (kind: EncounterKind, role: Role): string => (role === 'none' ? 'none' : role === 'both' ? 'headOn' : kind === 'crossing' ? (role === 'giveWay' ? 'crossingGive' : 'crossingStand') : kind)

export const miles = (t: T, value: number, digits = 1): string => t('unit.miles', { value: value.toFixed(digits) })

export function eventText(t: T, event: RunEvent, run: Run, fog = false): string {
  const who = event.who === 'other' ? 'other' : 'own'
  switch (event.kind) {
    case 'steady':
    case 'clear':
    case 'collision':
      return t(`encounter.event.${event.kind}`)
    case 'passed':
      return t('encounter.event.passed', { range: miles(t, run.closest.range) })
    case 'turn':
    case 'late':
      return t(`encounter.event.${event.kind}.${who}.${event.side ?? 'starboard'}${fog ? 'Fog' : ''}`, { degrees: event.degrees })
    default:
      return t(`encounter.event.${event.kind}.${who}`)
  }
}

/** The whistle signal that goes with an event when the ships are in sight of one another (Rule 34). */
export function eventSignal(event: RunEvent): SignalId | null {
  if (event.kind === 'doubt') return 'doubt'
  if (event.kind === 'turn' || event.kind === 'late') return event.side === 'port' ? 'toPort' : 'toStarboard'
  return null
}

/** Whether the true bearing of the other ship has changed noticeably. */
export const isSteady = (first: number, now: number): boolean => Math.abs(((now - first + 540) % 360) - 180) < 2

export const approachText = (t: T, s: Situation): string => (s.closing ? t('encounter.facts.in', { minutes: Math.round(s.tcpa) }) : t('encounter.facts.opening'))

/** Index of the last event that has happened. */
export const currentEvent = (run: Run, at: number): number => run.events.findLastIndex((e) => e.at <= at + 1e-6)

/** What happens at this moment: what each of the two ships does, when both act at once. */
export function momentText(t: T, run: Run, at: number, fog = false): string {
  const event = run.events[currentEvent(run, at)]
  return event ? run.events.filter((e) => e.at === event.at).map((e) => eventText(t, e, run, fog)).join(' ') : ''
}
