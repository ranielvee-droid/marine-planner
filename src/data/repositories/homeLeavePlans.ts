/**
 * `home_leave_plan` repository (lead interpretation 5): leave after a contract, the planned days
 * at home and the target date for the next joining. A plan belongs to a person and may be tied to
 * a contract (`assignmentId`, cleared automatically when that contract is deleted).
 * `domain/homeLeave.ts` computes the leave end and the days remaining.
 */
import { NotFoundError, ValidationError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { type HomeLeavePlanInput, type HomeLeavePlanPatch, homeLeavePlanInputSchema, homeLeavePlanPatchSchema } from '@/domain/schemas'
import type { HomeLeavePlan, HomeLeavePlanRow } from '@/domain/types'
import { type Executor, asIntOrNull, asTextOrNull, buildUpdate, validateWith, withTransaction } from './_shared'

export type { HomeLeavePlanInput, HomeLeavePlanPatch } from '@/domain/schemas'

const SELECT =
  'SELECT id, person_id, assignment_id, leave_start_date, planned_leave_days, leave_end_date, target_joining_date, notes, created_at, updated_at FROM home_leave_plan'

export function rowToHomeLeavePlan(row: HomeLeavePlanRow): HomeLeavePlan {
  return {
    id: row.id,
    personId: row.person_id,
    assignmentId: asTextOrNull(row.assignment_id),
    leaveStartDate: asTextOrNull(row.leave_start_date),
    plannedLeaveDays: asIntOrNull(row.planned_leave_days),
    leaveEndDate: asTextOrNull(row.leave_end_date),
    targetJoiningDate: asTextOrNull(row.target_joining_date),
    notes: asTextOrNull(row.notes),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function homeLeavePlanToRow(p: HomeLeavePlan): HomeLeavePlanRow {
  return {
    id: p.id,
    person_id: p.personId,
    assignment_id: p.assignmentId,
    leave_start_date: p.leaveStartDate,
    planned_leave_days: p.plannedLeaveDays,
    leave_end_date: p.leaveEndDate,
    target_joining_date: p.targetJoiningDate,
    notes: p.notes,
    created_at: p.createdAt,
    updated_at: p.updatedAt,
  }
}

/** Newest leave first; undated plans last. */
export async function listHomeLeavePlans(db: Executor, personId: string): Promise<HomeLeavePlan[]> {
  const rows = await db.query<HomeLeavePlanRow>(
    `${SELECT} WHERE person_id = ? ORDER BY (leave_start_date IS NULL) ASC, leave_start_date DESC, created_at DESC, rowid DESC`,
    [personId],
  )
  return rows.map(rowToHomeLeavePlan)
}

export async function getHomeLeavePlan(db: Executor, id: string): Promise<HomeLeavePlan | null> {
  const rows = await db.query<HomeLeavePlanRow>(`${SELECT} WHERE id = ?`, [id])
  const row = rows[0]
  return row ? rowToHomeLeavePlan(row) : null
}

export async function requireHomeLeavePlan(db: Executor, id: string): Promise<HomeLeavePlan> {
  const plan = await getHomeLeavePlan(db, id)
  if (!plan) throw new NotFoundError('home_leave_plan', id)
  return plan
}

/** The plan tied to a contract (newest), or null. */
export async function getHomeLeavePlanForAssignment(db: Executor, assignmentId: string): Promise<HomeLeavePlan | null> {
  const rows = await db.query<HomeLeavePlanRow>(`${SELECT} WHERE assignment_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1`, [assignmentId])
  const row = rows[0]
  return row ? rowToHomeLeavePlan(row) : null
}

/** The plan to show now: the newest by leave start (or creation), or null. */
export async function getLatestHomeLeavePlan(db: Executor, personId: string): Promise<HomeLeavePlan | null> {
  return (await listHomeLeavePlans(db, personId))[0] ?? null
}

/** A contract given as `assignmentId` must belong to the same person. */
async function checkAssignment(tx: Executor, personId: string, assignmentId: string | null | undefined): Promise<void> {
  if (assignmentId === undefined || assignmentId === null) return
  const rows = await tx.query<{ person_id: string }>('SELECT person_id FROM ship_assignment WHERE id = ?', [assignmentId])
  const owner = rows[0]?.person_id
  if (owner === undefined) throw new ValidationError('Invalid home leave plan', ['assignmentId: no such contract'])
  if (owner !== personId) throw new ValidationError('Invalid home leave plan', ['assignmentId: belongs to another person'])
}

export async function createHomeLeavePlan(db: Executor, input: HomeLeavePlanInput): Promise<HomeLeavePlan> {
  const data = validateWith(homeLeavePlanInputSchema, input, 'home leave plan')
  const now = nowIso()
  const plan: HomeLeavePlan = {
    id: newId(),
    personId: data.personId,
    assignmentId: data.assignmentId ?? null,
    leaveStartDate: data.leaveStartDate ?? null,
    plannedLeaveDays: data.plannedLeaveDays ?? null,
    leaveEndDate: data.leaveEndDate ?? null,
    targetJoiningDate: data.targetJoiningDate ?? null,
    notes: data.notes ?? null,
    createdAt: now,
    updatedAt: now,
  }
  await withTransaction(db, async (tx) => {
    await checkAssignment(tx, plan.personId, plan.assignmentId)
    await tx.run(
      'INSERT INTO home_leave_plan (id, person_id, assignment_id, leave_start_date, planned_leave_days, leave_end_date, target_joining_date, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [plan.id, plan.personId, plan.assignmentId, plan.leaveStartDate, plan.plannedLeaveDays, plan.leaveEndDate, plan.targetJoiningDate, plan.notes, now, now],
    )
  })
  return plan
}

export async function updateHomeLeavePlan(db: Executor, id: string, patch: HomeLeavePlanPatch): Promise<HomeLeavePlan> {
  const data = validateWith(homeLeavePlanPatchSchema, patch, 'home leave plan')
  return withTransaction(db, async (tx) => {
    const current = await requireHomeLeavePlan(tx, id)
    await checkAssignment(tx, current.personId, data.assignmentId)
    const update = buildUpdate({
      table: 'home_leave_plan',
      set: {
        assignment_id: data.assignmentId,
        leave_start_date: data.leaveStartDate,
        planned_leave_days: data.plannedLeaveDays,
        leave_end_date: data.leaveEndDate,
        target_joining_date: data.targetJoiningDate,
        notes: data.notes,
        updated_at: nowIso(),
      },
      whereValue: id,
    })
    if (update) await tx.run(update.sql, update.params)
    return requireHomeLeavePlan(tx, id)
  })
}

export async function deleteHomeLeavePlan(db: Executor, id: string): Promise<boolean> {
  const result = await db.run('DELETE FROM home_leave_plan WHERE id = ?', [id])
  return result.changes > 0
}

export const homeLeavePlansRepo = {
  list: listHomeLeavePlans,
  get: getHomeLeavePlan,
  require: requireHomeLeavePlan,
  getForAssignment: getHomeLeavePlanForAssignment,
  getLatest: getLatestHomeLeavePlan,
  create: createHomeLeavePlan,
  update: updateHomeLeavePlan,
  delete: deleteHomeLeavePlan,
}
