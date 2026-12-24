/**
 * `rest_day` repository (schema v7): the hours of rest record, one row per ship's day. The rules live in
 * `domain/restHours.ts`; this module only reads and writes days.
 *
 * A stored day whose work cannot be read comes back with `work: null`: it counts as not recorded, never as a
 * day of rest.
 */
import { NotFoundError, ValidationError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { tryParseJson } from '@/domain/json'
import { MAX_OFFSET_MINUTES } from '@/domain/jobOrders'
import { DAY_MIN, dayStart, normaliseWork } from '@/domain/restHours'
import { type RestDayInput, restDayInputSchema, restDayPatchSchema, restWorkSchema } from '@/domain/schemas'
import type { RestDay, RestDayRow, Ymd } from '@/domain/types'
import { type Executor, asIntOrNull, asTextOrNull, insertRow, validateWith, withTransaction } from './_shared'

export type { RestDayInput } from '@/domain/schemas'

const SELECT = 'SELECT id, person_id, assignment_id, day, offset_min, work_json, comment, confirmed_at, created_at, updated_at FROM rest_day'
const ORDER = 'ORDER BY day ASC, offset_min DESC, rowid ASC'

function readWork(json: string | null | undefined): RestDay['work'] {
  const parsed = tryParseJson(json)
  if (!parsed.ok) return null
  const result = restWorkSchema.safeParse(parsed.value)
  return result.success ? normaliseWork(result.data) : null
}

export function rowToRestDay(row: RestDayRow): RestDay {
  const offset = asIntOrNull(row.offset_min) ?? 0
  return {
    id: row.id,
    personId: row.person_id,
    assignmentId: asTextOrNull(row.assignment_id),
    day: row.day,
    offsetMinutes: Math.max(-MAX_OFFSET_MINUTES, Math.min(MAX_OFFSET_MINUTES, offset)),
    work: readWork(row.work_json),
    comment: asTextOrNull(row.comment),
    confirmedAt: asTextOrNull(row.confirmed_at),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function restDayToRow(d: RestDay): RestDayRow {
  return {
    id: d.id,
    person_id: d.personId,
    assignment_id: d.assignmentId,
    day: d.day,
    offset_min: d.offsetMinutes,
    // Work that could not be read stays unreadable: it must never come back as a day of rest.
    work_json: JSON.stringify(d.work),
    comment: d.comment,
    confirmed_at: d.confirmedAt,
    created_at: d.createdAt,
    updated_at: d.updatedAt,
  }
}

/** True once the ship's day is over: from then on, saving it confirms it. */
export function restDayEnded(day: Ymd, offsetMinutes: number, atIso: string): boolean {
  const start = dayStart(day, offsetMinutes)
  return start !== null && start + DAY_MIN <= Date.parse(atIso) / 60_000
}

/** The recorded days from `from` to `to` (ship's dates, both included), in time order. */
export async function listRestDays(db: Executor, personId: string, from: Ymd, to: Ymd): Promise<RestDay[]> {
  const rows = await db.query<RestDayRow>(`${SELECT} WHERE person_id = ? AND day >= ? AND day <= ? ${ORDER}`, [personId, from, to])
  return rows.map(rowToRestDay)
}

export async function getRestDay(db: Executor, id: string): Promise<RestDay | null> {
  const rows = await db.query<RestDayRow>(`${SELECT} WHERE id = ?`, [id])
  return rows[0] ? rowToRestDay(rows[0]) : null
}

export async function requireRestDay(db: Executor, id: string): Promise<RestDay> {
  const day = await getRestDay(db, id)
  if (!day) throw new NotFoundError('rest_day', id)
  return day
}

async function findByDay(db: Executor, personId: string, day: Ymd, offsetMinutes: number): Promise<RestDay | null> {
  const rows = await db.query<RestDayRow>(`${SELECT} WHERE person_id = ? AND day = ? AND offset_min = ?`, [personId, day, offsetMinutes])
  return rows[0] ? rowToRestDay(rows[0]) : null
}

/**
 * Creates or replaces a day. With `id`, that record changes (its date stays, its clock may move); without one,
 * the record of the same date and clock, or a new one. A day that has ended is confirmed by saving it. Leaving
 * `comment` out keeps the stored one.
 */
export async function saveRestDay(db: Executor, input: RestDayInput, now: () => string = nowIso): Promise<RestDay> {
  const data = validateWith(restDayInputSchema, input, 'rest day')
  const stamp = now()
  return withTransaction(db, async (tx) => {
    const current = data.id ? await requireRestDay(tx, data.id) : await findByDay(tx, data.personId, data.day, data.offsetMinutes)
    const next: RestDay = {
      id: current?.id ?? newId(),
      personId: current?.personId ?? data.personId,
      assignmentId: current?.assignmentId ?? data.assignmentId ?? null,
      day: current?.day ?? data.day,
      offsetMinutes: data.offsetMinutes,
      work: normaliseWork(data.work),
      comment: data.comment === undefined ? (current?.comment ?? null) : data.comment,
      confirmedAt: restDayEnded(current?.day ?? data.day, data.offsetMinutes, stamp) ? stamp : null,
      createdAt: current?.createdAt ?? stamp,
      updatedAt: stamp,
    }
    if (!current) {
      await insertRow(tx, 'rest_day', restDayToRow(next))
      return next
    }
    if (next.offsetMinutes !== current.offsetMinutes && (await findByDay(tx, next.personId, next.day, next.offsetMinutes))) {
      throw new ValidationError('Invalid rest day', ['offsetMinutes: this date is already recorded at that ship’s time'])
    }
    const row = restDayToRow(next)
    await tx.run('UPDATE rest_day SET offset_min = ?, work_json = ?, comment = ?, confirmed_at = ?, updated_at = ? WHERE id = ?', [
      row.offset_min,
      row.work_json,
      row.comment,
      row.confirmed_at,
      row.updated_at,
      next.id,
    ])
    return next
  })
}

/**
 * Changes the remark or the ship's time of a day, and nothing else: the work stays as it is (also when it cannot
 * be read), and a planned day is not confirmed by it.
 */
export async function patchRestDay(db: Executor, id: string, patch: { comment?: string | null; offsetMinutes?: number }, now: () => string = nowIso): Promise<RestDay> {
  const data = validateWith(restDayPatchSchema, patch, 'rest day')
  return withTransaction(db, async (tx) => {
    const current = await requireRestDay(tx, id)
    const stamp = now()
    const offsetMinutes = data.offsetMinutes ?? current.offsetMinutes
    const comment = data.comment === undefined ? current.comment : data.comment
    if (offsetMinutes !== current.offsetMinutes && (await findByDay(tx, current.personId, current.day, offsetMinutes))) {
      throw new ValidationError('Invalid rest day', ['offsetMinutes: this date is already recorded at that ship’s time'])
    }
    const confirmedAt = restDayEnded(current.day, offsetMinutes, stamp) ? current.confirmedAt : null
    await tx.run('UPDATE rest_day SET offset_min = ?, comment = ?, confirmed_at = ?, updated_at = ? WHERE id = ?', [offsetMinutes, comment, confirmedAt, stamp, id])
    return { ...current, offsetMinutes, comment, confirmedAt, updatedAt: stamp }
  })
}

/** Records several days at once (fill from the watches). Dates that have a record already are left alone. */
export async function fillRestDays(db: Executor, inputs: readonly RestDayInput[], now: () => string = nowIso): Promise<RestDay[]> {
  return withTransaction(db, async (tx) => {
    const saved: RestDay[] = []
    for (const input of inputs) {
      const taken = await tx.query('SELECT id FROM rest_day WHERE person_id = ? AND day = ?', [input.personId, input.day])
      if (taken.length === 0) saved.push(await saveRestDay(tx, { ...input, id: undefined }, now))
    }
    return saved
  })
}

/** Confirms a day that has ended, as it stands. */
export async function confirmRestDay(db: Executor, id: string, now: () => string = nowIso): Promise<RestDay> {
  return withTransaction(db, async (tx) => {
    const day = await requireRestDay(tx, id)
    const stamp = now()
    if (!restDayEnded(day.day, day.offsetMinutes, stamp)) throw new ValidationError('Invalid rest day', ['confirmedAt: the day has not ended'])
    await tx.run('UPDATE rest_day SET confirmed_at = ?, updated_at = ? WHERE id = ?', [stamp, stamp, id])
    return { ...day, confirmedAt: stamp, updatedAt: stamp }
  })
}

export async function deleteRestDay(db: Executor, id: string): Promise<boolean> {
  const result = await db.run('DELETE FROM rest_day WHERE id = ?', [id])
  return result.changes > 0
}

/** Puts deleted or replaced days back exactly as they were (Undo). */
export async function restoreRestDays(db: Executor, days: readonly RestDay[]): Promise<void> {
  await withTransaction(db, async (tx) => {
    for (const day of days) {
      await tx.run('DELETE FROM rest_day WHERE id = ?', [day.id])
      await insertRow(tx, 'rest_day', restDayToRow(day))
    }
  })
}

export const restDaysRepo = {
  list: listRestDays,
  get: getRestDay,
  require: requireRestDay,
  save: saveRestDay,
  patch: patchRestDay,
  fill: fillRestDays,
  confirm: confirmRestDay,
  delete: deleteRestDay,
  restore: restoreRestDays,
}
