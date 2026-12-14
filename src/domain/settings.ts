/**
 * App settings (docs/architecture.md §4.4): one JSON value per key in `app_setting`.
 * This module owns the keys, their zod schemas and defaults; `settingsRepo` stores them.
 * Reading never throws: unreadable stored values are repaired field by field or reset to
 * the default, and the incident is logged through errorReporting.
 */
import { z } from 'zod'
import { ValidationError } from './errors'
import { cloneJson, tryParseJson } from './json'
import { formatZodIssues, isoDateTimeSchema } from './schemas'

export { formatZodIssues } from './schemas'
import { LANGUAGES, THEMES } from './types'
import { reportWarning } from '@/data/platform/errorReporting'

export const themeSchema = z.enum(THEMES)
export const languageSchema = z.enum(LANGUAGES)

export const unitsSchema = z.object({
  distance: z.enum(['nm', 'km']),
  depth: z.enum(['m', 'ft']),
  speed: z.enum(['kn', 'km/h', 'm/s']),
  temperature: z.enum(['C', 'F']),
  pressure: z.enum(['hPa', 'mbar', 'inHg']),
})

export const timeSettingSchema = z.object({
  display: z.enum(['utc', 'zone']),
  /** Ship's clock offset from UTC in minutes (−14 h … +14 h). */
  zoneOffsetMinutes: z.number().int().min(-14 * 60).max(14 * 60),
  use24h: z.boolean(),
})

export const alertsSettingSchema = z.object({
  /** Months before an expiry at which an item turns "due". */
  monthsBefore: z.array(z.number().int().min(1).max(60)).max(6),
  onDay: z.boolean(),
})

export const backupSettingSchema = z.object({
  autoDaily: z.boolean(),
  keep: z.number().int().min(1).max(30),
  /** Days between "copy a backup off the phone" reminders; 0 = reminders off. */
  reminderDays: z.number().int().min(0).max(365),
  lastAutoAt: isoDateTimeSchema.optional(),
  lastReminderAt: isoDateTimeSchema.optional(),
})

export const securitySettingSchema = z.object({
  appLock: z.boolean(),
  meLock: z.boolean(),
  biometric: z.boolean(),
  autoLockMinutes: z.number().int().min(0).max(24 * 60),
  dbEncrypted: z.boolean(),
})

export const onboardingSettingSchema = z.object({
  completedAt: isoDateTimeSchema.optional(),
  draft: z.record(z.string(), z.unknown()).optional(),
  /** Onboarding choice: load the study/checklist templates when that phase ships. */
  loadTemplates: z.boolean().optional(),
})

export const deviceSettingSchema = z.object({
  id: z.string().max(64),
  name: z.string().max(100),
  role: z.enum(['main', 'secondary']),
})

/**
 * Sea service (Phase 2). `targetMonths` is the owner's target toward the next rank (2nd Officer):
 * no default, `null` until entered (owner decision). `countingRanks` are case-insensitive
 * fragments: a contract or entry counts toward the target when its rank contains one of them.
 */
export const seaServiceSettingSchema = z.object({
  targetMonths: z.number().min(0).max(600).nullable(),
  countingRanks: z.array(z.string().trim().min(1).max(100)).max(20),
})

/** Certificate expiry notifications (Phase 2): local hour, ship time, at which alerts fire. */
export const certificatesSettingSchema = z.object({
  notifyHour: z.number().int().min(0).max(23),
})

/**
 * When ship equipment and ship certificates turn "due soon" (lead decision 9): services repeating
 * every 12 months or less `shortIntervalMonths` before the date; longer intervals, fixed expiry dates
 * and ship certificates `longMonths` before it. Alerts go out on those dates and on the day.
 */
export const shipDueSoonSettingSchema = z.object({
  shortIntervalMonths: z.number().int().min(1).max(12),
  longMonths: z.number().int().min(1).max(24),
})

export const SHIP_DUE_SOON_DEFAULT = { shortIntervalMonths: 1, longMonths: 3 } as const

/**
 * Ship alerts (Phase 3): separate switches for equipment due dates, ship certificate expiry and
 * survey-window openings, and the ship's own "due soon" rule (`dueSoon`, not the personal `alerts`
 * windows). Same hour (`certificates.notifyHour`) and ship time as personal documents.
 */
export const shipAlertsSettingSchema = z.object({
  equipment: z.boolean(),
  certificates: z.boolean(),
  surveyWindows: z.boolean(),
  /** Defaults when missing, so settings and backups written before decision 9 still read. */
  dueSoon: shipDueSoonSettingSchema.default({ ...SHIP_DUE_SOON_DEFAULT }),
})

/** Inspection checklists (Phase 3): show the next due checklists on Home. */
export const checklistsSettingSchema = z.object({
  showOnHome: z.boolean(),
})

export const settingSchemas = {
  theme: themeSchema,
  language: languageSchema,
  units: unitsSchema,
  time: timeSettingSchema,
  alerts: alertsSettingSchema,
  backup: backupSettingSchema,
  security: securitySettingSchema,
  onboarding: onboardingSettingSchema,
  device: deviceSettingSchema,
  /** Vibration feedback on key actions (DESIGN.md motion). */
  haptics: z.boolean(),
  seaService: seaServiceSettingSchema,
  certificates: certificatesSettingSchema,
  shipAlerts: shipAlertsSettingSchema,
  checklists: checklistsSettingSchema,
} as const

export type SettingSchemas = typeof settingSchemas
export type SettingKey = keyof SettingSchemas
export type Settings = { [K in SettingKey]: z.output<SettingSchemas[K]> }
export type SettingValue<K extends SettingKey> = Settings[K]

export const SETTING_KEYS = Object.keys(settingSchemas) as readonly SettingKey[]

export function isSettingKey(key: unknown): key is SettingKey {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(settingSchemas, key)
}

/** Defaults for a fresh install. `device.id` is empty until `settingsRepo.ensureDevice` runs. */
export const SETTINGS: Readonly<Settings> = {
  theme: 'auto',
  language: 'en',
  units: { distance: 'nm', depth: 'm', speed: 'kn', temperature: 'C', pressure: 'hPa' },
  time: { display: 'utc', zoneOffsetMinutes: 0, use24h: true },
  alerts: { monthsBefore: [6, 3, 1], onDay: true },
  backup: { autoDaily: true, keep: 7, reminderDays: 7 },
  security: { appLock: false, meLock: false, biometric: false, autoLockMinutes: 5, dbEncrypted: false },
  onboarding: {},
  device: { id: '', name: '', role: 'main' },
  haptics: true,
  seaService: { targetMonths: null, countingRanks: ['Third Officer', '3rd Officer', '3/O'] },
  certificates: { notifyHour: 9 },
  shipAlerts: { equipment: true, certificates: true, surveyWindows: true, dueSoon: { ...SHIP_DUE_SOON_DEFAULT } },
  checklists: { showOnHome: true },
}

/** A fresh copy of the default value (safe to mutate). */
export function defaultSetting<K extends SettingKey>(key: K): SettingValue<K> {
  return cloneJson(SETTINGS[key])
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export interface SettingRepairResult<K extends SettingKey> {
  value: SettingValue<K>
  /** True when the stored value was not accepted as-is. */
  repaired: boolean
  issues: string[]
}

/**
 * Validates `value` against the key's schema. On failure, object settings keep every field
 * that is individually valid and take defaults for the rest; anything else falls back to the
 * default. Never throws.
 */
export function repairSetting<K extends SettingKey>(key: K, value: unknown): SettingRepairResult<K> {
  const schema: z.ZodType = settingSchemas[key]
  const strict = schema.safeParse(value)
  if (strict.success) return { value: strict.data as SettingValue<K>, repaired: false, issues: [] }
  const issues = formatZodIssues(strict.error)
  const fallback = defaultSetting(key)
  if (schema instanceof z.ZodObject && isPlainObject(value) && isPlainObject(fallback)) {
    const merged: Record<string, unknown> = { ...fallback }
    for (const [field, fieldSchema] of Object.entries(schema.shape as Record<string, z.ZodType>)) {
      if (!Object.prototype.hasOwnProperty.call(value, field)) continue
      const result = fieldSchema.safeParse(value[field])
      if (!result.success) continue
      if (result.data === undefined) delete merged[field]
      else merged[field] = result.data
    }
    const again = schema.safeParse(merged)
    if (again.success) return { value: again.data as SettingValue<K>, repaired: true, issues }
  }
  return { value: fallback, repaired: true, issues }
}

/**
 * Parses the JSON stored for `key`. Missing or invalid data yields the default (repaired where
 * possible) and a warning in the error log; this function never throws.
 */
export function parseSetting<K extends SettingKey>(key: K, json: string | null | undefined): SettingValue<K> {
  if (json === null || json === undefined) return defaultSetting(key)
  const parsed = tryParseJson(json)
  if (!parsed.ok) {
    warnInvalid(key, [`invalid JSON: ${parsed.error}`])
    return defaultSetting(key)
  }
  const repaired = repairSetting(key, parsed.value)
  if (repaired.repaired) warnInvalid(key, repaired.issues)
  return repaired.value
}

function warnInvalid(key: SettingKey, issues: string[]): void {
  try {
    reportWarning(`Setting "${key}" was invalid and has been repaired or reset`, { source: 'settings', key, issues })
  } catch {
    // Reporting must never break reading a setting.
  }
}

/** Strict validation for writes: throws `ValidationError` with readable issues. */
export function validateSetting<K extends SettingKey>(key: K, value: unknown): SettingValue<K> {
  const schema: z.ZodType = settingSchemas[key]
  const result = schema.safeParse(value)
  if (!result.success) {
    throw new ValidationError(`Invalid value for setting "${key}"`, formatZodIssues(result.error), { key })
  }
  return result.data as SettingValue<K>
}

export function serializeSetting<K extends SettingKey>(key: K, value: SettingValue<K>): string {
  return JSON.stringify(validateSetting(key, value))
}
