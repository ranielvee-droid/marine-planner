/**
 * Words for the ship's register (pure): status words, the "Service due 02 Jan 2027" line, item names.
 * The words come from `shipregister` (shared with alerts and reports) and `ship-equipment`.
 */
import { dueLabel, lsaTypeLabel, type LsaPreset } from '@/domain/shipPresets'
import type { DueStatus, DueStatusWord } from '@/domain/shipDue'
import type { LsaDue, LsaItem, LsaStatusOverride } from '@/domain/types'

export type Translate = (key: string, options?: Record<string, unknown>) => string

export const dueStatusWord = (status: DueStatusWord, t: Translate): string => t(`shipregister:dueStatus.${status}`)

export const itemTypeLabel = (item: Pick<LsaItem, 'typeKey' | 'customType'>, t: Translate): string => lsaTypeLabel(item, (k) => t(k))

export const dueName = (due: Pick<LsaDue, 'kind' | 'customLabel'>, t: Translate): string => dueLabel(due, (k) => t(k))

export const overrideWord = (flag: Exclude<LsaStatusOverride, 'none'> | LsaStatusOverride, t: Translate): string => t(`shipregister:overrides.${flag}`)

/**
 * What lapses, as the subject of "… expires 02 Jan 2027": "Battery", "HRU", or nothing for a plain
 * expiry date ("Expires 02 Jan 2027"). A custom label always names it.
 */
function expirySubject(due: Pick<LsaDue, 'kind' | 'customLabel'>, t: Translate): string | null {
  if (due.customLabel?.trim()) return due.customLabel.trim()
  if (due.kind === 'battery_expiry') return t('ship-equipment:subject.battery')
  if (due.kind === 'hru_expiry') return t('ship-equipment:subject.hru')
  if (due.kind === 'expiry') return null
  return dueName(due, t)
}

/**
 * The data line of one tracked date: "Service due 02 Jan 2027", "Battery expires 01 Mar 2027",
 * "Expiry date 01 Dec 2026" (the placard beside it says Expired), "Annual test: no date entered". Dates are pre-formatted by `formatDate`.
 */
export function dueLine(
  due: Pick<LsaDue, 'kind' | 'customLabel'>,
  status: Pick<DueStatus, 'nextDue' | 'daysLeft' | 'expires'>,
  t: Translate,
  formatDate: (ymd: string) => string,
  /** Under a heading that already names the date ("Annual test"): "Due 14 Mar 2027". */
  short = false,
): string {
  if (!status.nextDue) return short ? t('ship-equipment:line.noDateShort') : t('ship-equipment:line.noDate', { label: dueName(due, t) })
  const date = formatDate(status.nextDue)
  const past = (status.daysLeft ?? 0) < 0
  if (short) return t(status.expires ? (past ? 'ship-equipment:line.expiredPlain' : 'ship-equipment:line.expiresPlain') : 'ship-equipment:line.duePlain', { date })
  if (status.expires) {
    const subject = expirySubject(due, t)
    if (subject === null) return t(past ? 'ship-equipment:line.expiredPlain' : 'ship-equipment:line.expiresPlain', { date })
    return t(past ? 'ship-equipment:line.expired' : 'ship-equipment:line.expires', { label: subject, date })
  }
  return t('ship-equipment:line.due', { label: dueName(due, t), date })
}

/** Interval in words ("Every 12 months") or "Fixed expiry date". */
export function dueScheduleText(due: Pick<LsaDue, 'mode' | 'intervalMonths'>, t: Translate): string {
  if (due.mode === 'expiry') return t('shipregister:dueModes.expiry')
  return due.intervalMonths ? t('shipregister:intervalMonths', { count: due.intervalMonths }) : t('ship-equipment:detail.noInterval')
}

/** What a preset tracks, in one plain line: "Service every 12 months, HRU expiry every 24 months". */
export function presetSummary(preset: LsaPreset, t: Translate): string {
  if (preset.dues.length === 0) return preset.countByLocation ? t('ship-equipment:types.counted') : t('ship-equipment:types.noDates')
  const parts = preset.dues.map((due, index) => {
    const label = dueName({ kind: due.kind, customLabel: null }, t)
    // Later parts start lower case ("…, renewal every 60 months"); acronyms such as HRU keep their capitals.
    const name = index > 0 && /^[A-Z][a-z]/.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label
    return due.mode === 'interval' ? t('ship-equipment:types.every', { name, schedule: dueScheduleText(due, t).toLowerCase() }) : t('ship-equipment:types.fixed', { name })
  })
  const text = parts.join(t('ship-equipment:types.joiner'))
  return preset.countByLocation ? t('ship-equipment:types.countedWith', { text }) : text
}

