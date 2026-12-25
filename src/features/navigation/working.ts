import { useTranslation } from 'react-i18next'

import type { Step } from '@/lib/astro'

import type { CalcResult } from './calc'
import type { InputKey } from './inputs'

/** A core step tagged with the working section it belongs to. */
export type WorkingStep = Step & { group?: string }

/** What the working table shows: a step as computed now, or as the log stored it. */
export interface DisplayStep {
  key: string
  label: string
  value: string
  group?: string
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const
/** "2026-06-21 08:30:00": how results saved before the display format stored their times. */
const ISO_DATE_TIME = /\b(\d{4})-(\d{2})-(\d{2})[ T](\d{2}:\d{2}:\d{2}(?:\.\d+)?)/g
/** The core's capital qualifiers (bridge shorthand), sentence case on screen (craft rule C8). */
const QUALIFIERS: Record<string, string> = { TOWARD: 'Toward', AWAY: 'Away', HIGH: 'High', LOW: 'Low', NIL: 'Nil' }
const QUALIFIER_CAPS = /\b(TOWARD|AWAY|HIGH|LOW|NIL)\b/g

/**
 * A step as the officer reads it: an ISO date-time (results saved before the display format) becomes
 * "21 Jun 2026 08:30:00" with no-break spaces, and the core's capital qualifiers ("4.1 nm TOWARD",
 * "1.4° LOW") become sentence case, lower case inside a label's sentence. The figures are not touched.
 */
export function presentStep<S extends DisplayStep>(s: S): S {
  return { ...s, label: presentText(s.label, 'label'), value: presentText(s.value, 'value') }
}

export function presentText(text: string, role: 'label' | 'value' = 'value'): string {
  return text
    .replace(ISO_DATE_TIME, (_m, y: string, mo: string, d: string, clock: string) => `${d}\u00A0${MONTHS[Number(mo) - 1] ?? mo}\u00A0${y}\u00A0${clock}`)
    .replace(/(\d{2}:\d{2}:\d{2}(?:\.\d+)?) UTC\b/g, '$1\u00A0UTC')
    .replace(QUALIFIER_CAPS, (word: string) => (role === 'label' ? (QUALIFIERS[word] ?? word).toLowerCase() : (QUALIFIERS[word] ?? word)))
}

export const WORKING_GROUPS = ['time', 'corrections', 'almanac', 'triangle', 'intercept', 'azimuth', 'amplitude', 'gyro', 'compass', 'run', 'lines', 'fix', 'sunrise', 'sunset', 'noon', 'latitude', 'plots', 'trial', 'clearance', 'tide', 'track', 'other'] as const
export type WorkingGroup = (typeof WORKING_GROUPS)[number]

export function tagSteps(steps: readonly Step[], group: WorkingGroup | ((step: Step) => WorkingGroup)): WorkingStep[] {
  return steps.map((s) => ({ ...s, group: typeof group === 'function' ? group(s) : group }))
}

/** Consecutive steps of one group form one section, in the order given. */
export function groupSteps<S extends DisplayStep>(steps: readonly S[]): { group: string; steps: S[] }[] {
  const out: { group: string; steps: S[] }[] = []
  for (const s of steps) {
    const g = s.group ?? 'other'
    const last = out[out.length - 1]
    if (last && last.group === g) last.steps.push(s)
    else out.push({ group: g, steps: [s] })
  }
  return out
}

export type ResultState = { status: 'loading' } | { status: 'incomplete'; missing: InputKey[] } | { status: 'error'; message: string } | { status: 'ready' }

/** "Enter the time, the latitude and the sextant altitude to see the result." */
export function useIncompleteText(): (missing: readonly InputKey[]) => string {
  const { t, i18n } = useTranslation('navigation')
  return (missing) => {
    const names = missing.map((k) => t(`missing.${k}`))
    let list = names.join(', ')
    try {
      list = new Intl.ListFormat(i18n.language || 'en', { style: 'long', type: 'conjunction' }).format(names)
    } catch {
      // Older WebViews: the comma list is fine.
    }
    return t('result.incomplete', { fields: list })
  }
}


/** The panel's state from a calculation. */
export function resultState(calc: CalcResult<unknown>): ResultState {
  return calc.status === 'ready' ? { status: 'ready' } : calc.status === 'error' ? { status: 'error', message: calc.message } : { status: 'incomplete', missing: calc.missing }
}
