/**
 * Working steps. Every navigation function returns the intermediate values it used as data, so the
 * UI can show an expandable "working" list and the log can store it. `key` is stable (for i18n and
 * tests); `label` is the English default; `value` is display text; `num` is the raw number in the
 * unit named by `unit`, when there is one.
 */
export type StepUnit = 'deg' | 'arcmin' | 'nm' | 'hours' | 'minutes' | 'seconds' | 'ratio' | 'au' | 'km' | 'jd'

export interface Step {
  key: string
  label: string
  value: string
  num?: number
  unit?: StepUnit
}

export function step(key: string, label: string, value: string, num?: number, unit?: StepUnit): Step {
  const s: Step = { key, label, value }
  if (num !== undefined) s.num = num
  if (unit !== undefined) s.unit = unit
  return s
}

/** The fixed sentence every navigation tool shows (owner's binding rule). */
export const CROSS_CHECK_NOTICE = "Cross-check only. Doesn't replace official methods, publications or ECDIS."
