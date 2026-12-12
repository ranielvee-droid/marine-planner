/**
 * `error_log` repository (docs/architecture.md §10). Keeps the newest `ERROR_LOG_MAX` rows.
 * Deliberately independent of errorReporting.ts, which writes through it.
 */
import { firstNumber } from '@/data/db/Database'
import { nowIso } from '@/domain/ids'
import { safeJsonStringify, tryParseJson } from '@/domain/json'
import { ERROR_LEVELS, type ErrorLevel, type ErrorLogEntry, type ErrorLogRow } from '@/domain/types'
import { type Executor, asText, asTextOrNull, clampLimit } from './_shared'

export const ERROR_LOG_MAX = 500
export const ERROR_LOG_MESSAGE_MAX = 4000
export const ERROR_LOG_STACK_MAX = 16_000
export const ERROR_LOG_CONTEXT_MAX = 8000

export interface ErrorLogInput {
  at?: string
  level: ErrorLevel
  source?: string | null
  message: string
  stack?: string | null
  context?: Record<string, unknown> | null
}

function isErrorLevel(value: unknown): value is ErrorLevel {
  return typeof value === 'string' && (ERROR_LEVELS as readonly string[]).includes(value)
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

export function rowToErrorLogEntry(row: ErrorLogRow): ErrorLogEntry {
  const parsed = tryParseJson(row.context_json)
  const context = parsed.ok && parsed.value !== null && typeof parsed.value === 'object' && !Array.isArray(parsed.value) ? (parsed.value as Record<string, unknown>) : null
  return {
    id: Number(row.id),
    at: row.at,
    level: isErrorLevel(row.level) ? row.level : 'error',
    source: asTextOrNull(row.source),
    message: asText(row.message),
    stack: asTextOrNull(row.stack),
    context,
  }
}

const SELECT = 'SELECT id, at, level, source, message, stack, context_json FROM error_log'

/** Inserts an entry and prunes the table to `keep` rows (default 500). */
export async function addErrorLog(db: Executor, input: ErrorLogInput, options: { keep?: number } = {}): Promise<ErrorLogEntry> {
  const at = input.at ?? nowIso()
  const level = isErrorLevel(input.level) ? input.level : 'error'
  const message = truncate(asText(input.message).trim(), ERROR_LOG_MESSAGE_MAX) || '(no message)'
  const stack = input.stack ? truncate(input.stack, ERROR_LOG_STACK_MAX) : null
  const source = input.source ? truncate(input.source, 200) : null
  const contextJson = input.context ? safeJsonStringify(input.context, { maxLength: ERROR_LOG_CONTEXT_MAX }) : null
  const result = await db.run('INSERT INTO error_log (at, level, source, message, stack, context_json) VALUES (?, ?, ?, ?, ?, ?)', [
    at,
    level,
    source,
    message,
    stack,
    contextJson,
  ])
  const id = result.lastId ?? firstNumber(await db.query('SELECT MAX(id) AS id FROM error_log'))
  await pruneErrorLog(db, options.keep ?? ERROR_LOG_MAX)
  return { id, at, level, source, message, stack, context: input.context ?? null }
}

export async function listErrorLog(db: Executor, limit = 100): Promise<ErrorLogEntry[]> {
  const rows = await db.query<ErrorLogRow>(`${SELECT} ORDER BY id DESC LIMIT ?`, [clampLimit(limit, 100)])
  return rows.map(rowToErrorLogEntry)
}

export async function countErrorLog(db: Executor): Promise<number> {
  return firstNumber(await db.query('SELECT COUNT(*) AS n FROM error_log'))
}

export async function clearErrorLog(db: Executor): Promise<number> {
  const result = await db.run('DELETE FROM error_log')
  return result.changes
}

/** Deletes everything but the newest `keep` rows. Returns rows deleted. */
export async function pruneErrorLog(db: Executor, keep = ERROR_LOG_MAX): Promise<number> {
  const keepRows = Math.max(0, Math.trunc(keep))
  const result = await db.run('DELETE FROM error_log WHERE id NOT IN (SELECT id FROM error_log ORDER BY id DESC LIMIT ?)', [keepRows])
  return result.changes
}

export const errorLogRepo = {
  add: addErrorLog,
  list: listErrorLog,
  count: countErrorLog,
  clear: clearErrorLog,
  prune: pruneErrorLog,
}
