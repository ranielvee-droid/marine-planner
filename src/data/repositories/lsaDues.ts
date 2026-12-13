/**
 * `lsa_due` and `lsa_service_log` repositories: the tracked dates of an LSA/FFA item and the
 * history of "Mark done" (Phase 3, lead interpretation 1).
 *
 * - A due is either an interval (last done + interval months) or a fixed expiry date; an optional
 *   hand-set `overrideNextDue` wins until the next "Mark done". Status is computed by
 *   `domain/shipDue.ts`, never stored.
 * - `markLsaDueDone` moves last-done forward (or sets the new expiry) and writes a service-log
 *   entry in the same transaction, so the history is kept.
 * - `ship_id` is always copied from the item; a due can never point at another ship's item.
 */
import { NotFoundError, ValidationError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import {
  type LsaDueDraft,
  type LsaDueInput,
  type LsaDuePatch,
  type MarkDoneInput,
  type ServiceLogPatch,
  lsaDueDraftSchema,
  lsaDueInputSchema,
  lsaDuePatchSchema,
  markDoneInputSchema,
  serviceLogPatchSchema,
} from '@/domain/schemas'
import { getDueKindInfo, getLsaPreset } from '@/domain/shipPresets'
import { markDone, nextDueDate } from '@/domain/shipDue'
import { compareYmd } from '@/domain/ymd'
import { todayYmd } from '@/lib/dates'
import { getSetting } from './settings'
import { LSA_DUE_KINDS, LSA_DUE_MODES, type LsaDue, type LsaDueKind, type LsaDueMode, type LsaDueRow, type LsaServiceLog, type LsaServiceLogRow } from '@/domain/types'
import { type Executor, asIntOrNull, asText, asTextOrNull, buildUpdate, clampLimit, insertRow, oneOf, validateWith, withTransaction } from './_shared'

export type { LsaDueDraft, LsaDueInput, LsaDuePatch, MarkDoneInput, ServiceLogPatch } from '@/domain/schemas'

const DUE_COLUMNS =
  'id, ship_id, item_id, kind, custom_label, mode, interval_months, last_done_date, expiry_date, override_next_due, position, notes, created_at, updated_at'
const SELECT_DUE = `SELECT ${DUE_COLUMNS} FROM lsa_due`
const DUE_ORDER = 'ORDER BY position ASC, created_at ASC, rowid ASC'
const LOG_COLUMNS = 'id, ship_id, item_id, due_id, kind, done_date, done_by, note, due_date_before, next_due_after, created_at'

export function rowToLsaDue(row: LsaDueRow): LsaDue {
  return {
    id: row.id,
    shipId: row.ship_id,
    itemId: row.item_id,
    kind: oneOf<LsaDueKind>(LSA_DUE_KINDS, row.kind, 'custom'),
    customLabel: asTextOrNull(row.custom_label),
    mode: oneOf<LsaDueMode>(LSA_DUE_MODES, row.mode, 'interval'),
    intervalMonths: asIntOrNull(row.interval_months),
    lastDoneDate: asTextOrNull(row.last_done_date),
    expiryDate: asTextOrNull(row.expiry_date),
    overrideNextDue: asTextOrNull(row.override_next_due),
    position: asIntOrNull(row.position) ?? 0,
    notes: asTextOrNull(row.notes),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function lsaDueToRow(due: LsaDue): LsaDueRow {
  return {
    id: due.id,
    ship_id: due.shipId,
    item_id: due.itemId,
    kind: due.kind,
    custom_label: due.customLabel,
    mode: due.mode,
    interval_months: due.intervalMonths,
    last_done_date: due.lastDoneDate,
    expiry_date: due.expiryDate,
    override_next_due: due.overrideNextDue,
    position: due.position,
    notes: due.notes,
    created_at: due.createdAt,
    updated_at: due.updatedAt,
  }
}

export function rowToServiceLog(row: LsaServiceLogRow): LsaServiceLog {
  return {
    id: row.id,
    shipId: row.ship_id,
    itemId: row.item_id,
    dueId: row.due_id,
    kind: oneOf<LsaDueKind>(LSA_DUE_KINDS, row.kind, 'custom'),
    doneDate: asText(row.done_date),
    doneBy: asTextOrNull(row.done_by),
    note: asTextOrNull(row.note),
    dueDateBefore: asTextOrNull(row.due_date_before),
    nextDueAfter: asTextOrNull(row.next_due_after),
    createdAt: row.created_at,
  }
}

/** The preset's default dues as drafts (empty for a custom or unknown type). Defaults carry `verify` in the presets. */
export function presetDueDrafts(typeKey: string | null | undefined): LsaDueDraft[] {
  return (getLsaPreset(typeKey)?.dues ?? []).map((d) => ({ kind: d.kind, mode: d.mode, intervalMonths: d.intervalMonths }))
}

/** Builds a due from a draft for an item (no I/O). Mode defaults to the kind's usual mode. */
export function buildLsaDue(draft: LsaDueDraft, item: { id: string; shipId: string }, position: number, now: string = nowIso()): LsaDue {
  const data = validateWith(lsaDueDraftSchema, draft, 'due')
  return {
    id: newId(),
    shipId: item.shipId,
    itemId: item.id,
    kind: data.kind,
    customLabel: data.customLabel ?? null,
    mode: data.mode ?? getDueKindInfo(data.kind)?.defaultMode ?? 'interval',
    intervalMonths: data.intervalMonths ?? null,
    lastDoneDate: data.lastDoneDate ?? null,
    expiryDate: data.expiryDate ?? null,
    overrideNextDue: data.overrideNextDue ?? null,
    position,
    notes: data.notes ?? null,
    createdAt: now,
    updatedAt: now,
  }
}

/** Inserts a built due (inside the caller's transaction). */
export async function insertLsaDue(tx: Executor, due: LsaDue): Promise<void> {
  await insertRow(tx, 'lsa_due', lsaDueToRow(due))
}

async function itemShip(db: Executor, itemId: string): Promise<{ id: string; shipId: string }> {
  const rows = await db.query<{ id: string; ship_id: string }>('SELECT id, ship_id FROM lsa_item WHERE id = ?', [itemId])
  const row = rows[0]
  if (!row) throw new NotFoundError('lsa_item', itemId)
  return { id: row.id, shipId: row.ship_id }
}

/** An item's dues in display order (preset order first). */
export async function listLsaDues(db: Executor, itemId: string): Promise<LsaDue[]> {
  const rows = await db.query<LsaDueRow>(`${SELECT_DUE} WHERE item_id = ? ${DUE_ORDER}`, [itemId])
  return rows.map(rowToLsaDue)
}

/** Every due of a ship's register (alerts, the dashboard, reports). */
export async function listLsaDuesForShip(db: Executor, shipId: string): Promise<LsaDue[]> {
  const rows = await db.query<LsaDueRow>(`${SELECT_DUE} WHERE ship_id = ? ORDER BY item_id ASC, position ASC, created_at ASC, rowid ASC`, [shipId])
  return rows.map(rowToLsaDue)
}

export async function getLsaDue(db: Executor, id: string): Promise<LsaDue | null> {
  const rows = await db.query<LsaDueRow>(`${SELECT_DUE} WHERE id = ?`, [id])
  const row = rows[0]
  return row ? rowToLsaDue(row) : null
}

export async function requireLsaDue(db: Executor, id: string): Promise<LsaDue> {
  const due = await getLsaDue(db, id)
  if (!due) throw new NotFoundError('lsa_due', id)
  return due
}

/** Adds a tracked date to an item (at the end). Throws `NotFoundError` for an unknown item. */
export async function createLsaDue(db: Executor, input: LsaDueInput): Promise<LsaDue> {
  const data = validateWith(lsaDueInputSchema, input, 'due')
  return withTransaction(db, async (tx) => {
    const item = await itemShip(tx, data.itemId)
    const max = await tx.query<{ m: number | null }>('SELECT MAX(position) AS m FROM lsa_due WHERE item_id = ?', [item.id])
    const { itemId: _itemId, ...draft } = data
    const due = buildLsaDue(draft, item, (max[0]?.m ?? -1) + 1)
    await insertLsaDue(tx, due)
    return due
  })
}

/** Partial patch (`undefined` = unchanged, `null` = cleared). Throws `NotFoundError` / `ValidationError`. */
export async function updateLsaDue(db: Executor, id: string, patch: LsaDuePatch): Promise<LsaDue> {
  const data = validateWith(lsaDuePatchSchema, patch, 'due')
  return withTransaction(db, async (tx) => {
    await requireLsaDue(tx, id)
    const update = buildUpdate({
      table: 'lsa_due',
      set: {
        kind: data.kind,
        custom_label: data.customLabel,
        mode: data.mode,
        interval_months: data.intervalMonths,
        last_done_date: data.lastDoneDate,
        expiry_date: data.expiryDate,
        override_next_due: data.overrideNextDue,
        notes: data.notes,
        updated_at: nowIso(),
      },
      whereValue: id,
    })
    if (update) await tx.run(update.sql, update.params)
    return requireLsaDue(tx, id)
  })
}

/** Deletes a due and its service log. */
export async function deleteLsaDue(db: Executor, id: string): Promise<boolean> {
  const result = await db.run('DELETE FROM lsa_due WHERE id = ?', [id])
  return result.changes > 0
}

/** Sets the dues' order within an item. `orderedIds` must be exactly the item's due ids. */
export async function reorderLsaDues(db: Executor, itemId: string, orderedIds: readonly string[]): Promise<LsaDue[]> {
  return withTransaction(db, async (tx) => {
    const current = await listLsaDues(tx, itemId)
    assertPermutation(current.map((d) => d.id), orderedIds, 'dues')
    const now = nowIso()
    for (const [position, id] of orderedIds.entries()) await tx.run('UPDATE lsa_due SET position = ?, updated_at = ? WHERE id = ?', [position, now, id])
    return listLsaDues(tx, itemId)
  })
}

/** Throws `ValidationError` unless `ordered` is a permutation of `existing`. */
export function assertPermutation(existing: readonly string[], ordered: readonly string[], what: string): void {
  const a = [...existing].sort()
  const b = [...ordered].sort()
  if (a.length !== b.length || a.some((id, i) => id !== b[i])) {
    throw new ValidationError(`Invalid ${what} order`, [`expected each of the ${existing.length} ${what} exactly once`])
  }
}

export interface MarkDoneResult {
  due: LsaDue
  log: LsaServiceLog
}

/** Today's ship date from the `time` setting (`now` injectable for tests). */
export async function shipToday(db: Executor, now: () => Date = () => new Date()): Promise<string> {
  const time = await getSetting(db, 'time')
  return todayYmd(time.zoneOffsetMinutes, now())
}

export interface MarkDoneOptions {
  /** Clock for the default date (tests). */
  now?: () => Date
}

/**
 * "Mark done" in one call: in one transaction, moves last-done to `date` (default: today's ship
 * date) in interval mode, or stores the new expiry (expiry mode, `newExpiryDate` required), clears
 * a hand-set next due, and writes the service-log entry (`dueDateBefore` → `nextDueAfter`). A date
 * after today is refused. Correct it afterwards with `updateServiceLogEntry`.
 * Throws `NotFoundError` / `ValidationError`.
 */
export async function markLsaDueDone(db: Executor, dueId: string, input: MarkDoneInput = {}, options: MarkDoneOptions = {}): Promise<MarkDoneResult> {
  const data = validateWith(markDoneInputSchema, input, 'mark done')
  return withTransaction(db, async (tx) => {
    const due = await requireLsaDue(tx, dueId)
    const today = data.today ?? (await shipToday(tx, options.now))
    const { patch, log } = markDone(due, data.date ?? today, { newExpiryDate: data.newExpiryDate ?? null, today })
    const now = nowIso()
    await tx.run('UPDATE lsa_due SET last_done_date = COALESCE(?, last_done_date), expiry_date = COALESCE(?, expiry_date), override_next_due = NULL, updated_at = ? WHERE id = ?', [
      patch.lastDoneDate ?? null,
      patch.expiryDate ?? null,
      now,
      dueId,
    ])
    const entry: LsaServiceLog = {
      id: newId(),
      shipId: due.shipId,
      itemId: due.itemId,
      dueId,
      kind: log.kind,
      doneDate: log.doneDate,
      doneBy: data.by?.trim() ? data.by.trim() : null,
      note: data.note?.trim() ? data.note : null,
      dueDateBefore: log.dueDateBefore,
      nextDueAfter: log.nextDueAfter,
      createdAt: now,
    }
    await insertRow(tx, 'lsa_service_log', {
      id: entry.id,
      ship_id: entry.shipId,
      item_id: entry.itemId,
      due_id: entry.dueId,
      kind: entry.kind,
      done_date: entry.doneDate,
      done_by: entry.doneBy,
      note: entry.note,
      due_date_before: entry.dueDateBefore,
      next_due_after: entry.nextDueAfter,
      created_at: entry.createdAt,
    } satisfies LsaServiceLogRow)
    return { due: await requireLsaDue(tx, dueId), log: entry }
  })
}

export interface ServiceLogQuery {
  itemId?: string
  dueId?: string
  limit?: number
}

/** Service history, newest done date first. Give `itemId` or `dueId`. */
export async function listServiceLog(db: Executor, query: ServiceLogQuery): Promise<LsaServiceLog[]> {
  const where = query.dueId ? 'due_id = ?' : 'item_id = ?'
  const value = query.dueId ?? query.itemId
  if (!value) return []
  const rows = await db.query<LsaServiceLogRow>(
    `SELECT ${LOG_COLUMNS} FROM lsa_service_log WHERE ${where} ORDER BY done_date DESC, created_at DESC, rowid DESC LIMIT ?`,
    [value, clampLimit(query.limit, 500)],
  )
  return rows.map(rowToServiceLog)
}

/**
 * Corrects a "Mark done" afterwards (date, who, note). When it is the due's latest entry, the due
 * follows: interval mode moves last-done to the corrected date; expiry mode takes `newExpiryDate`.
 * Throws `NotFoundError` / `ValidationError`.
 */
export async function updateServiceLogEntry(db: Executor, id: string, patch: ServiceLogPatch): Promise<MarkDoneResult> {
  const data = validateWith(serviceLogPatchSchema, patch, 'service log entry')
  return withTransaction(db, async (tx) => {
    const rows = await tx.query<LsaServiceLogRow>(`SELECT ${LOG_COLUMNS} FROM lsa_service_log WHERE id = ?`, [id])
    if (!rows[0]) throw new NotFoundError('lsa_service_log', id)
    const entry = rowToServiceLog(rows[0])
    const due = await requireLsaDue(tx, entry.dueId)
    const latest = (await listServiceLog(tx, { dueId: due.id, limit: 1 }))[0]
    const isLatest = latest?.id === entry.id
    const doneDate = data.doneDate ?? entry.doneDate
    let nextDueAfter = entry.nextDueAfter
    const now = nowIso()
    if (isLatest && due.mode === 'interval' && data.doneDate !== undefined) {
      await tx.run('UPDATE lsa_due SET last_done_date = ?, updated_at = ? WHERE id = ?', [doneDate, now, due.id])
      nextDueAfter = nextDueDate({ ...due, lastDoneDate: doneDate, overrideNextDue: null }).date
    }
    if (data.newExpiryDate !== undefined) {
      if (!isLatest || due.mode !== 'expiry') throw new ValidationError('Invalid service log entry', ['newExpiryDate: only for the latest entry of a fixed-date item'])
      if (compareYmd(data.newExpiryDate, doneDate) <= 0) throw new ValidationError('Invalid service log entry', ['newExpiryDate: must be after the date done'])
      await tx.run('UPDATE lsa_due SET expiry_date = ?, updated_at = ? WHERE id = ?', [data.newExpiryDate, now, due.id])
      nextDueAfter = data.newExpiryDate
    }
    await tx.run('UPDATE lsa_service_log SET done_date = ?, done_by = ?, note = ?, next_due_after = ? WHERE id = ?', [
      doneDate,
      data.doneBy === undefined ? entry.doneBy : data.doneBy?.trim() || null,
      data.note === undefined ? entry.note : data.note?.trim() ? data.note : null,
      nextDueAfter,
      id,
    ])
    const updated = await tx.query<LsaServiceLogRow>(`SELECT ${LOG_COLUMNS} FROM lsa_service_log WHERE id = ?`, [id])
    return { due: await requireLsaDue(tx, due.id), log: rowToServiceLog(updated[0] as LsaServiceLogRow) }
  })
}

/** Removes one history entry (a mistaken "Mark done"). The due's dates are not changed. */
export async function deleteServiceLogEntry(db: Executor, id: string): Promise<boolean> {
  const result = await db.run('DELETE FROM lsa_service_log WHERE id = ?', [id])
  return result.changes > 0
}

export const lsaDuesRepo = {
  list: listLsaDues,
  listForShip: listLsaDuesForShip,
  get: getLsaDue,
  require: requireLsaDue,
  create: createLsaDue,
  update: updateLsaDue,
  delete: deleteLsaDue,
  reorder: reorderLsaDues,
  markDone: markLsaDueDone,
  serviceLog: listServiceLog,
  updateLogEntry: updateServiceLogEntry,
  deleteLogEntry: deleteServiceLogEntry,
  presetDrafts: presetDueDrafts,
}
