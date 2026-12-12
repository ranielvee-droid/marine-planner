/**
 * Drafts for multi-step flows (docs/architecture.md §7): JSON objects stored in `app_setting`
 * under `draft.<key>`. They are not settings (the settings repository ignores these keys) and
 * travel with backups because `app_setting` does.
 */
import type { z } from 'zod'
import type { Executor } from '@/data/repositories/_shared'
import { ValidationError } from '@/domain/errors'
import { nowIso } from '@/domain/ids'
import { tryParseJson } from '@/domain/json'

export const DRAFT_PREFIX = 'draft.'
/** Largest serialized draft accepted (characters). */
export const MAX_DRAFT_CHARS = 256 * 1024
const KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/

export function draftSettingKey(key: string): string {
  if (!KEY_PATTERN.test(key)) throw new ValidationError('Invalid draft key', [`key: 1–64 letters, digits, ".", "_" or "-" (got "${key}")`])
  return `${DRAFT_PREFIX}${key}`
}

function isPlainJson(value: unknown, depth = 0): boolean {
  if (depth > 32) return false
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true
  if (typeof value === 'number') return Number.isFinite(value)
  if (Array.isArray(value)) return value.every((v) => isPlainJson(v, depth + 1))
  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value) as unknown
    if (proto !== Object.prototype && proto !== null) return false
    return Object.values(value as Record<string, unknown>).every((v) => v === undefined || isPlainJson(v, depth + 1))
  }
  return false
}

/** Stores `obj` (a plain JSON object or array). Throws ValidationError for anything else. */
export async function saveDraft(db: Executor, key: string, obj: unknown): Promise<void> {
  const settingKey = draftSettingKey(key)
  if (typeof obj !== 'object' || obj === null || !isPlainJson(obj)) {
    throw new ValidationError('Invalid draft', ['value: must be a plain JSON object or array'])
  }
  const json = JSON.stringify(obj)
  if (json.length > MAX_DRAFT_CHARS) throw new ValidationError('Invalid draft', [`value: larger than ${MAX_DRAFT_CHARS} characters`])
  await db.run('INSERT OR REPLACE INTO app_setting (key, value_json, updated_at) VALUES (?, ?, ?)', [settingKey, json, nowIso()])
}

/**
 * Returns the stored draft, or null when there is none or it is unreadable. With `schema`, a
 * draft that does not match is treated as absent.
 */
export async function loadDraft<T = unknown>(db: Executor, key: string, schema?: z.ZodType<T>): Promise<T | null> {
  const rows = await db.query<{ value_json: string }>('SELECT value_json FROM app_setting WHERE key = ?', [draftSettingKey(key)])
  const row = rows[0]
  if (!row) return null
  const parsed = tryParseJson(row.value_json)
  if (!parsed.ok || typeof parsed.value !== 'object' || parsed.value === null) return null
  if (!schema) return parsed.value as T
  const result = schema.safeParse(parsed.value)
  return result.success ? result.data : null
}

export async function clearDraft(db: Executor, key: string): Promise<void> {
  await db.run('DELETE FROM app_setting WHERE key = ?', [draftSettingKey(key)])
}
