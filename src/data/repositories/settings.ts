/**
 * `app_setting` repository: JSON by key with typed accessors from `domain/settings.ts`.
 * Reads never throw (invalid data is repaired or defaulted, and logged); writes validate
 * strictly and throw `ValidationError`.
 */
import { newId, nowIso } from '@/domain/ids'
import {
  SETTING_KEYS,
  type SettingKey,
  type SettingValue,
  type Settings,
  defaultSetting,
  isSettingKey,
  parseSetting,
  serializeSetting,
  validateSetting,
} from '@/domain/settings'
import type { AppSettingRow } from '@/domain/types'
import { type Executor, withTransaction } from './_shared'

export type { SettingKey, SettingValue, Settings } from '@/domain/settings'

/** Keys whose value is an object (eligible for `patchSetting`). */
export type ObjectSettingKey = { [K in SettingKey]: Settings[K] extends object ? K : never }[SettingKey]

export async function getAllSettings(db: Executor): Promise<Settings> {
  const rows = await db.query<AppSettingRow>('SELECT key, value_json, updated_at FROM app_setting')
  const stored = new Map(rows.map((row) => [row.key, row.value_json]))
  const settings: Partial<Record<SettingKey, unknown>> = {}
  for (const key of SETTING_KEYS) settings[key] = parseSetting(key, stored.get(key))
  return settings as Settings
}

export async function getSetting<K extends SettingKey>(db: Executor, key: K): Promise<SettingValue<K>> {
  const rows = await db.query<Pick<AppSettingRow, 'value_json'>>('SELECT value_json FROM app_setting WHERE key = ?', [key])
  return parseSetting(key, rows[0]?.value_json)
}

/** Validates, stores and returns the normalised value. Throws `ValidationError`. */
export async function setSetting<K extends SettingKey>(db: Executor, key: K, value: SettingValue<K>): Promise<SettingValue<K>> {
  const json = serializeSetting(key, value)
  await db.run('INSERT OR REPLACE INTO app_setting (key, value_json, updated_at) VALUES (?, ?, ?)', [key, json, nowIso()])
  return JSON.parse(json) as SettingValue<K>
}

/** Stores several keys atomically; nothing is written if any value is invalid. */
export async function setManySettings(db: Executor, values: Partial<Settings>): Promise<void> {
  const entries: Array<{ key: SettingKey; json: string }> = []
  for (const [key, value] of Object.entries(values as Record<string, unknown>)) {
    if (!isSettingKey(key) || value === undefined) continue
    entries.push({ key, json: JSON.stringify(validateSetting(key, value)) })
  }
  if (entries.length === 0) return
  await withTransaction(db, async (tx) => {
    const now = nowIso()
    for (const entry of entries) {
      await tx.run('INSERT OR REPLACE INTO app_setting (key, value_json, updated_at) VALUES (?, ?, ?)', [entry.key, entry.json, now])
    }
  })
}

/** Shallow-merges `patch` into an object setting (pass `undefined` to drop an optional field). */
export async function patchSetting<K extends ObjectSettingKey>(
  db: Executor,
  key: K,
  patch: Partial<SettingValue<K>>,
): Promise<SettingValue<K>> {
  const current = await getSetting(db, key)
  const next = { ...(current as object), ...(patch as object) } as SettingValue<K>
  return setSetting(db, key, next)
}

/** Removes the stored value so the default applies again. */
export async function resetSetting<K extends SettingKey>(db: Executor, key: K): Promise<SettingValue<K>> {
  await db.run('DELETE FROM app_setting WHERE key = ?', [key])
  return defaultSetting(key)
}

/** Gives this installation a stable device id (used in backup manifests). Idempotent. */
export async function ensureDeviceSetting(db: Executor, defaults: { name?: string } = {}): Promise<Settings['device']> {
  const current = await getSetting(db, 'device')
  if (current.id) return current
  return setSetting(db, 'device', { ...current, id: newId(), name: defaults.name ?? current.name })
}

export const settingsRepo = {
  getAll: getAllSettings,
  get: getSetting,
  set: setSetting,
  setMany: setManySettings,
  patch: patchSetting,
  reset: resetSetting,
  ensureDevice: ensureDeviceSetting,
}
