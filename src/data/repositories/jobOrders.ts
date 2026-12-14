/**
 * `job_order` repository (schema v5): the duty calendar's job orders. A job belongs to the person and
 * to the contract that was current when it was given; the calendar shows the current contract's jobs
 * and the ones tied to no contract (`listJobOrdersInScope`).
 *
 * Dates and times arrive as typed (Postel's law, `domain/jobOrders.ts`): `{ date: '14/12/2026',
 * time: '1430', offsetMinutes: 480 }` is stored as the UTC instant plus the offset. Reading is lenient:
 * a hand-edited or damaged row is shown with safe values instead of breaking the calendar.
 *
 * Status: "done" stamps `done_at` (unless one is given); leaving "done" clears it.
 */
import { NotFoundError, ValidationError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { MAX_OFFSET_MINUTES, momentEndMs, momentFromInput, tidyGivenBy } from '@/domain/jobOrders'
import { type JobOrderInput, type JobOrderMomentInput, type JobOrderPatch, jobOrderInputSchema, jobOrderPatchSchema } from '@/domain/schemas'
import {
  JOB_ORDER_PRIORITIES,
  JOB_ORDER_REMINDERS,
  JOB_ORDER_STATUSES,
  type JobOrder,
  type JobOrderRow,
  type JobOrderStatus,
  type ShipMoment,
} from '@/domain/types'
import { type Executor, asIntOrNull, asText, asTextOrNull, buildUpdate, insertRow, intToBool, oneOf, validateWith, withTransaction } from './_shared'

export type { JobOrderInput, JobOrderPatch, JobOrderMomentInput } from '@/domain/schemas'

const COLUMNS =
  'id, person_id, assignment_id, title, details, given_by, start_at, start_offset_min, start_has_time, due_at, due_offset_min, due_has_time, status, done_at, notes, reminder, priority, created_at, updated_at'
const SELECT = `SELECT ${COLUMNS} FROM job_order`

function readOffset(value: unknown): number {
  const n = asIntOrNull(value) ?? 0
  return Math.max(-MAX_OFFSET_MINUTES, Math.min(MAX_OFFSET_MINUTES, n))
}

/** A stored instant, normalised; null when it cannot be read. */
function readInstant(value: unknown): string | null {
  const text = asTextOrNull(value)
  if (!text) return null
  const ms = Date.parse(text)
  return Number.isNaN(ms) ? null : new Date(ms).toISOString()
}

export function rowToJobOrder(row: JobOrderRow): JobOrder {
  const dueAt = readInstant(row.due_at) ?? readInstant(row.created_at) ?? new Date(0).toISOString()
  const startAt = readInstant(row.start_at)
  return {
    id: row.id,
    personId: row.person_id,
    assignmentId: asTextOrNull(row.assignment_id),
    title: asText(row.title),
    details: asTextOrNull(row.details),
    givenBy: asTextOrNull(row.given_by),
    start: startAt ? { at: startAt, offsetMinutes: readOffset(row.start_offset_min), hasTime: intToBool(row.start_has_time) } : null,
    due: { at: dueAt, offsetMinutes: readOffset(row.due_offset_min), hasTime: intToBool(row.due_has_time) },
    status: oneOf(JOB_ORDER_STATUSES, row.status, 'to_do'),
    doneAt: readInstant(row.done_at),
    notes: asTextOrNull(row.notes),
    reminder: oneOf(JOB_ORDER_REMINDERS, row.reminder, 'none'),
    priority: oneOf(JOB_ORDER_PRIORITIES, row.priority, 'normal'),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function jobOrderToRow(j: JobOrder): JobOrderRow {
  return {
    id: j.id,
    person_id: j.personId,
    assignment_id: j.assignmentId,
    title: j.title,
    details: j.details,
    given_by: j.givenBy,
    start_at: j.start?.at ?? null,
    start_offset_min: j.start?.offsetMinutes ?? null,
    start_has_time: j.start?.hasTime ? 1 : 0,
    due_at: j.due.at,
    due_offset_min: j.due.offsetMinutes,
    due_has_time: j.due.hasTime ? 1 : 0,
    status: j.status,
    done_at: j.doneAt,
    notes: j.notes,
    reminder: j.reminder,
    priority: j.priority,
    created_at: j.createdAt,
    updated_at: j.updatedAt,
  }
}

function toMoment(input: JobOrderMomentInput, field: 'start' | 'due'): ShipMoment {
  const moment = momentFromInput(input)
  if (!moment) throw new ValidationError('Invalid job order', [`${field}: the date or time cannot be read`])
  return moment
}

/** The start must not be after the due moment (a whole-day start may share the due day). */
function checkOrder(start: ShipMoment | null, due: ShipMoment): void {
  if (start && Date.parse(start.at) > momentEndMs(due)) throw new ValidationError('Invalid job order', ['start: after the due date'])
}

/** A contract given as `assignmentId` must belong to the same person. */
async function checkAssignment(tx: Executor, personId: string, assignmentId: string | null | undefined): Promise<void> {
  if (assignmentId === undefined || assignmentId === null) return
  const rows = await tx.query<{ person_id: string }>('SELECT person_id FROM ship_assignment WHERE id = ?', [assignmentId])
  const owner = rows[0]?.person_id
  if (owner === undefined) throw new ValidationError('Invalid job order', ['assignmentId: no such contract'])
  if (owner !== personId) throw new ValidationError('Invalid job order', ['assignmentId: belongs to another person'])
}

const ORDER = 'ORDER BY due_at ASC, title ASC, rowid ASC'

/** Every job order of the person, soonest due first. */
export async function listJobOrders(db: Executor, personId: string): Promise<JobOrder[]> {
  const rows = await db.query<JobOrderRow>(`${SELECT} WHERE person_id = ? ${ORDER}`, [personId])
  return rows.map(rowToJobOrder)
}

/**
 * The jobs the calendar shows: those of the given contract (the current one) and those tied to no
 * contract. With no current contract (`null`), only the untied ones: the last ship's jobs stay with it.
 */
export async function listJobOrdersInScope(db: Executor, personId: string, assignmentId: string | null): Promise<JobOrder[]> {
  const rows = assignmentId
    ? await db.query<JobOrderRow>(`${SELECT} WHERE person_id = ? AND (assignment_id = ? OR assignment_id IS NULL) ${ORDER}`, [personId, assignmentId])
    : await db.query<JobOrderRow>(`${SELECT} WHERE person_id = ? AND assignment_id IS NULL ${ORDER}`, [personId])
  return rows.map(rowToJobOrder)
}

/** Every job order with a reminder that is not done (the notification planner reads these). */
export async function listJobOrdersWithReminders(db: Executor): Promise<JobOrder[]> {
  const rows = await db.query<JobOrderRow>(`${SELECT} WHERE reminder <> 'none' AND status <> 'done' ${ORDER}`)
  return rows.map(rowToJobOrder)
}

export async function getJobOrder(db: Executor, id: string): Promise<JobOrder | null> {
  const rows = await db.query<JobOrderRow>(`${SELECT} WHERE id = ?`, [id])
  const row = rows[0]
  return row ? rowToJobOrder(row) : null
}

export async function requireJobOrder(db: Executor, id: string): Promise<JobOrder> {
  const job = await getJobOrder(db, id)
  if (!job) throw new NotFoundError('job_order', id)
  return job
}

/**
 * Who gave the person's recent jobs, most recent first, without repeats (case-insensitive): the
 * suggestions under the "Given by" field (recognition over recall).
 */
export async function recentGivenBy(db: Executor, personId: string, limit = 6): Promise<string[]> {
  const rows = await db.query<{ given_by: string | null }>(
    "SELECT given_by FROM job_order WHERE person_id = ? AND given_by IS NOT NULL AND trim(given_by) <> '' ORDER BY updated_at DESC, rowid DESC LIMIT 200",
    [personId],
  )
  const seen = new Set<string>()
  const out: string[] = []
  for (const row of rows) {
    const value = tidyGivenBy(row.given_by)
    if (!value || seen.has(value.toLowerCase())) continue
    seen.add(value.toLowerCase())
    out.push(value)
    if (out.length >= Math.max(1, Math.trunc(limit))) break
  }
  return out
}

export async function createJobOrder(db: Executor, input: JobOrderInput, now: () => string = nowIso): Promise<JobOrder> {
  const data = validateWith(jobOrderInputSchema, input, 'job order')
  const due = toMoment(data.due, 'due')
  const start = data.start ? toMoment(data.start, 'start') : null
  checkOrder(start, due)
  const stamp = now()
  const status: JobOrderStatus = data.status ?? 'to_do'
  const job: JobOrder = {
    id: newId(),
    personId: data.personId,
    assignmentId: data.assignmentId ?? null,
    title: data.title,
    details: data.details ?? null,
    givenBy: tidyGivenBy(data.givenBy),
    start,
    due,
    status,
    doneAt: status === 'done' ? (data.doneAt ?? stamp) : null,
    notes: data.notes ?? null,
    reminder: data.reminder ?? 'none',
    priority: data.priority ?? 'normal',
    createdAt: stamp,
    updatedAt: stamp,
  }
  await withTransaction(db, async (tx) => {
    await checkAssignment(tx, job.personId, job.assignmentId)
    await insertRow(tx, 'job_order', jobOrderToRow(job))
  })
  return job
}

/**
 * Partial update. `start: null` clears the start. Changing `status` stamps or clears `doneAt` (an
 * explicit `doneAt` in the patch wins while the job is done).
 */
export async function updateJobOrder(db: Executor, id: string, patch: JobOrderPatch, now: () => string = nowIso): Promise<JobOrder> {
  const data = validateWith(jobOrderPatchSchema, patch, 'job order')
  return withTransaction(db, async (tx) => {
    const current = await requireJobOrder(tx, id)
    await checkAssignment(tx, current.personId, data.assignmentId)
    const due = data.due !== undefined ? toMoment(data.due, 'due') : current.due
    const start = data.start === undefined ? current.start : data.start === null ? null : toMoment(data.start, 'start')
    if (data.due !== undefined || data.start !== undefined) checkOrder(start, due)
    const stamp = now()
    const status = data.status ?? current.status
    let doneAt: string | null | undefined
    if (status !== 'done') doneAt = current.doneAt === null ? undefined : null
    else if (data.doneAt !== undefined) doneAt = data.doneAt ?? stamp
    else if (current.status !== 'done' || current.doneAt === null) doneAt = stamp
    const startChanged = data.start !== undefined
    const update = buildUpdate({
      table: 'job_order',
      set: {
        assignment_id: data.assignmentId,
        title: data.title,
        details: data.details,
        given_by: data.givenBy === undefined ? undefined : tidyGivenBy(data.givenBy),
        start_at: startChanged ? (start?.at ?? null) : undefined,
        start_offset_min: startChanged ? (start?.offsetMinutes ?? null) : undefined,
        start_has_time: startChanged ? (start?.hasTime ? 1 : 0) : undefined,
        due_at: data.due !== undefined ? due.at : undefined,
        due_offset_min: data.due !== undefined ? due.offsetMinutes : undefined,
        due_has_time: data.due !== undefined ? (due.hasTime ? 1 : 0) : undefined,
        status: data.status,
        done_at: doneAt,
        notes: data.notes,
        reminder: data.reminder,
        priority: data.priority,
        updated_at: stamp,
      },
      whereValue: id,
    })
    if (update) await tx.run(update.sql, update.params)
    return requireJobOrder(tx, id)
  })
}

/** One tap: "Start" (in progress), "Mark done" (stamps now), or back to "To do". */
export async function setJobOrderStatus(db: Executor, id: string, status: JobOrderStatus, now: () => string = nowIso): Promise<JobOrder> {
  return updateJobOrder(db, id, { status }, now)
}

export async function deleteJobOrder(db: Executor, id: string): Promise<boolean> {
  const result = await db.run('DELETE FROM job_order WHERE id = ?', [id])
  return result.changes > 0
}

export const jobOrdersRepo = {
  list: listJobOrders,
  listInScope: listJobOrdersInScope,
  listWithReminders: listJobOrdersWithReminders,
  get: getJobOrder,
  require: requireJobOrder,
  recentGivenBy,
  create: createJobOrder,
  update: updateJobOrder,
  setStatus: setJobOrderStatus,
  delete: deleteJobOrder,
}
