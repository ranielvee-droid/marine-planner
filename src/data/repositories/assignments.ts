import { NotFoundError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { type AssignmentInput, type AssignmentPatch, assignmentInputSchema, assignmentPatchSchema } from '@/domain/schemas'
import type { ShipAssignment, ShipAssignmentRow, Ymd } from '@/domain/types'
import { addMonthsYmd } from '@/domain/ymd'
import {
  type Executor,
  asIntOrNull,
  asText,
  asTextOrNull,
  boolToInt,
  buildUpdate,
  intToBool,
  validateWith,
  withTransaction,
} from './_shared'

export type { AssignmentInput, AssignmentPatch } from '@/domain/schemas'

const SELECT =
  'SELECT id, person_id, ship_id, rank, sign_on_date, contract_months, planned_sign_off_date, sign_off_date, is_current, notes, created_at, updated_at FROM ship_assignment'
/** Current contract first, then newest sign-on; undated contracts last. */
const ORDER = 'ORDER BY is_current DESC, (sign_on_date IS NULL) ASC, sign_on_date DESC, created_at DESC, rowid DESC'

export function rowToAssignment(row: ShipAssignmentRow): ShipAssignment {
  return {
    id: row.id,
    personId: row.person_id,
    shipId: row.ship_id,
    rank: asText(row.rank),
    signOnDate: asTextOrNull(row.sign_on_date),
    contractMonths: asIntOrNull(row.contract_months),
    plannedSignOffDate: asTextOrNull(row.planned_sign_off_date),
    signOffDate: asTextOrNull(row.sign_off_date),
    isCurrent: intToBool(row.is_current),
    notes: asTextOrNull(row.notes),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function assignmentToRow(a: ShipAssignment): ShipAssignmentRow {
  return {
    id: a.id,
    person_id: a.personId,
    ship_id: a.shipId,
    rank: a.rank,
    sign_on_date: a.signOnDate,
    contract_months: a.contractMonths,
    planned_sign_off_date: a.plannedSignOffDate,
    sign_off_date: a.signOffDate,
    is_current: boolToInt(a.isCurrent),
    notes: a.notes,
    created_at: a.createdAt,
    updated_at: a.updatedAt,
  }
}

/** Sign-on date plus the contract length in calendar months, or `null` when either is missing. */
export function derivePlannedSignOff(signOnDate: Ymd | null | undefined, contractMonths: number | null | undefined): Ymd | null {
  if (!signOnDate || contractMonths === null || contractMonths === undefined) return null
  return addMonthsYmd(signOnDate, contractMonths)
}

export async function listAssignmentsForPerson(db: Executor, personId: string): Promise<ShipAssignment[]> {
  const rows = await db.query<ShipAssignmentRow>(`${SELECT} WHERE person_id = ? ${ORDER}`, [personId])
  return rows.map(rowToAssignment)
}

export async function listAssignmentsForShip(db: Executor, shipId: string): Promise<ShipAssignment[]> {
  const rows = await db.query<ShipAssignmentRow>(`${SELECT} WHERE ship_id = ? ${ORDER}`, [shipId])
  return rows.map(rowToAssignment)
}

export async function getAssignment(db: Executor, id: string): Promise<ShipAssignment | null> {
  const rows = await db.query<ShipAssignmentRow>(`${SELECT} WHERE id = ?`, [id])
  const row = rows[0]
  return row ? rowToAssignment(row) : null
}

export async function requireAssignment(db: Executor, id: string): Promise<ShipAssignment> {
  const assignment = await getAssignment(db, id)
  if (!assignment) throw new NotFoundError('ship_assignment', id)
  return assignment
}

export async function getCurrentAssignment(db: Executor, personId: string): Promise<ShipAssignment | null> {
  const rows = await db.query<ShipAssignmentRow>(
    `${SELECT} WHERE person_id = ? AND is_current = 1 ORDER BY updated_at DESC, created_at DESC LIMIT 1`,
    [personId],
  )
  const row = rows[0]
  return row ? rowToAssignment(row) : null
}

async function clearCurrentIn(tx: Executor, personId: string, exceptId: string | null, now: string): Promise<number> {
  const result = exceptId
    ? await tx.run('UPDATE ship_assignment SET is_current = 0, updated_at = ? WHERE person_id = ? AND is_current = 1 AND id <> ?', [
        now,
        personId,
        exceptId,
      ])
    : await tx.run('UPDATE ship_assignment SET is_current = 0, updated_at = ? WHERE person_id = ? AND is_current = 1', [now, personId])
  return result.changes
}

/**
 * Creates a contract. `plannedSignOffDate` is derived from `signOnDate` + `contractMonths`
 * unless given explicitly (including `null`). `isCurrent: true` clears the person's other
 * current contract in the same transaction.
 */
export async function createAssignment(db: Executor, input: AssignmentInput): Promise<ShipAssignment> {
  const data = validateWith(assignmentInputSchema, input, 'assignment')
  const now = nowIso()
  const assignment: ShipAssignment = {
    id: newId(),
    personId: data.personId,
    shipId: data.shipId,
    rank: data.rank ?? '',
    signOnDate: data.signOnDate ?? null,
    contractMonths: data.contractMonths ?? null,
    plannedSignOffDate:
      data.plannedSignOffDate !== undefined ? data.plannedSignOffDate : derivePlannedSignOff(data.signOnDate, data.contractMonths),
    signOffDate: data.signOffDate ?? null,
    isCurrent: data.isCurrent ?? false,
    notes: data.notes ?? null,
    createdAt: now,
    updatedAt: now,
  }
  await withTransaction(db, async (tx) => {
    if (assignment.isCurrent) await clearCurrentIn(tx, assignment.personId, null, now)
    await tx.run(
      `INSERT INTO ship_assignment (id, person_id, ship_id, rank, sign_on_date, contract_months, planned_sign_off_date, sign_off_date, is_current, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        assignment.id,
        assignment.personId,
        assignment.shipId,
        assignment.rank,
        assignment.signOnDate,
        assignment.contractMonths,
        assignment.plannedSignOffDate,
        assignment.signOffDate,
        boolToInt(assignment.isCurrent),
        assignment.notes,
        assignment.createdAt,
        assignment.updatedAt,
      ],
    )
  })
  return assignment
}

/**
 * Partial patch. A `plannedSignOffDate` in the patch (even `null`) is a manual value and wins.
 * Otherwise, when the sign-on date or contract length changes and the stored planned date was
 * not set by hand (null, or equal to the previously derived value), it is derived again.
 */
export async function updateAssignment(db: Executor, id: string, patch: AssignmentPatch): Promise<ShipAssignment> {
  const data = validateWith(assignmentPatchSchema, patch, 'assignment')
  return withTransaction(db, async (tx) => {
    const current = await requireAssignment(tx, id)
    const nextSignOn = data.signOnDate !== undefined ? data.signOnDate : current.signOnDate
    const nextMonths = data.contractMonths !== undefined ? data.contractMonths : current.contractMonths
    let planned: Ymd | null | undefined = data.plannedSignOffDate
    if (planned === undefined && (nextSignOn !== current.signOnDate || nextMonths !== current.contractMonths)) {
      const previouslyDerived = derivePlannedSignOff(current.signOnDate, current.contractMonths)
      const setByHand = current.plannedSignOffDate !== null && current.plannedSignOffDate !== previouslyDerived
      if (!setByHand) planned = derivePlannedSignOff(nextSignOn, nextMonths)
    }
    const now = nowIso()
    const nextPersonId = data.personId ?? current.personId
    const willBeCurrent = data.isCurrent ?? current.isCurrent
    // One current contract per person, also when a current contract moves to another person.
    if (willBeCurrent && (data.isCurrent === true || nextPersonId !== current.personId)) await clearCurrentIn(tx, nextPersonId, id, now)
    const update = buildUpdate({
      table: 'ship_assignment',
      set: {
        person_id: data.personId,
        ship_id: data.shipId,
        rank: data.rank,
        sign_on_date: data.signOnDate,
        contract_months: data.contractMonths,
        planned_sign_off_date: planned,
        sign_off_date: data.signOffDate,
        is_current: data.isCurrent === undefined ? undefined : boolToInt(data.isCurrent),
        notes: data.notes,
        updated_at: now,
      },
      whereValue: id,
    })
    if (update) await tx.run(update.sql, update.params)
    return requireAssignment(tx, id)
  })
}

/** Marks one contract as current and clears the person's others. Throws `NotFoundError`. */
export async function setCurrentAssignment(db: Executor, assignmentId: string): Promise<ShipAssignment> {
  return withTransaction(db, async (tx) => {
    const assignment = await requireAssignment(tx, assignmentId)
    const now = nowIso()
    await clearCurrentIn(tx, assignment.personId, assignmentId, now)
    await tx.run('UPDATE ship_assignment SET is_current = 1, updated_at = ? WHERE id = ?', [now, assignmentId])
    return requireAssignment(tx, assignmentId)
  })
}

/** No current contract for the person (e.g. after signing off). Returns rows changed. */
export async function clearCurrentAssignment(db: Executor, personId: string): Promise<number> {
  return clearCurrentIn(db, personId, null, nowIso())
}

export async function deleteAssignment(db: Executor, id: string): Promise<boolean> {
  return withTransaction(db, async (tx) => {
    await tx.run(
      "DELETE FROM attachment WHERE owner_table = 'watch_schedule' AND owner_id IN (SELECT id FROM watch_schedule WHERE assignment_id = ?)",
      [id],
    )
    const result = await tx.run('DELETE FROM ship_assignment WHERE id = ?', [id])
    await tx.run('DELETE FROM attachment WHERE owner_table = ? AND owner_id = ?', ['ship_assignment', id])
    return result.changes > 0
  })
}

export const assignmentsRepo = {
  listForPerson: listAssignmentsForPerson,
  listForShip: listAssignmentsForShip,
  get: getAssignment,
  require: requireAssignment,
  getCurrent: getCurrentAssignment,
  create: createAssignment,
  update: updateAssignment,
  setCurrent: setCurrentAssignment,
  clearCurrent: clearCurrentAssignment,
  delete: deleteAssignment,
  derivePlannedSignOff,
}
