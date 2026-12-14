import { useTranslation } from 'react-i18next'

import type { Step } from '@/lib/astro'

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

export const WORKING_GROUPS = ['time', 'corrections', 'almanac', 'triangle', 'intercept', 'azimuth', 'amplitude', 'gyro', 'compass', 'run', 'lines', 'fix', 'other'] as const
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

