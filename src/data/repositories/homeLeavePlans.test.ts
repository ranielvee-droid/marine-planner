import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { homeLeavePlanFormSchema } from '@/domain/schemas'
import { makeTestDb, seedAssignment, seedPerson } from '@/test/utils'
import { deleteAssignment } from './assignments'
import {
  createHomeLeavePlan,
  deleteHomeLeavePlan,
  getHomeLeavePlan,
  getHomeLeavePlanForAssignment,
  getLatestHomeLeavePlan,
  listHomeLeavePlans,
  updateHomeLeavePlan,
} from './homeLeavePlans'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

describe('homeLeavePlansRepo', () => {
  it('creates a plan tied to a contract and finds it by contract and as the latest', async () => {
    const contract = await seedAssignment(db)
    const plan = await createHomeLeavePlan(db, {
      personId: contract.personId,
      assignmentId: contract.id,
      leaveStartDate: '2027-04-02',
      plannedLeaveDays: 60,
      targetJoiningDate: '2027-06-15',
    })
    expect(plan).toMatchObject({ assignmentId: contract.id, plannedLeaveDays: 60, leaveEndDate: null })
    expect((await getHomeLeavePlanForAssignment(db, contract.id))?.id).toBe(plan.id)
    const older = await createHomeLeavePlan(db, { personId: contract.personId, leaveStartDate: '2025-01-01' })
    expect((await listHomeLeavePlans(db, contract.personId)).map((p) => p.id)).toEqual([plan.id, older.id])
    expect((await getLatestHomeLeavePlan(db, contract.personId))?.id).toBe(plan.id)
    expect(await getLatestHomeLeavePlan(db, 'nobody')).toBeNull()
  })

  it('keeps the plan when its contract is deleted (link cleared)', async () => {
    const contract = await seedAssignment(db)
    const plan = await createHomeLeavePlan(db, { personId: contract.personId, assignmentId: contract.id })
    await deleteAssignment(db, contract.id)
    expect((await getHomeLeavePlan(db, plan.id))?.assignmentId).toBeNull()
  })

  it('refuses a contract of another person or that does not exist', async () => {
    const mine = await seedPerson(db)
    const theirs = await seedAssignment(db)
    await expect(createHomeLeavePlan(db, { personId: mine.id, assignmentId: theirs.id })).rejects.toThrow(/another person/)
    await expect(createHomeLeavePlan(db, { personId: mine.id, assignmentId: 'nope' })).rejects.toThrow(/no such contract/)
    const plan = await createHomeLeavePlan(db, { personId: mine.id })
    await expect(updateHomeLeavePlan(db, plan.id, { assignmentId: theirs.id })).rejects.toBeInstanceOf(ValidationError)
  })

  it('updates, validates and deletes', async () => {
    const person = await seedPerson(db)
    const plan = await createHomeLeavePlan(db, { personId: person.id, plannedLeaveDays: 30 })
    expect(await updateHomeLeavePlan(db, plan.id, { plannedLeaveDays: null, leaveEndDate: '2027-05-01', notes: 'n' })).toMatchObject({ plannedLeaveDays: null, leaveEndDate: '2027-05-01', notes: 'n' })
    await expect(updateHomeLeavePlan(db, plan.id, { plannedLeaveDays: 1.5 })).rejects.toBeInstanceOf(ValidationError)
    await expect(updateHomeLeavePlan(db, plan.id, { plannedLeaveDays: 9999 })).rejects.toBeInstanceOf(ValidationError)
    await expect(updateHomeLeavePlan(db, 'missing', {})).rejects.toBeInstanceOf(NotFoundError)
    expect(homeLeavePlanFormSchema.safeParse({ leaveStartDate: '2027-04-02', leaveEndDate: '2027-04-01' }).success).toBe(false)
    expect(homeLeavePlanFormSchema.safeParse({ leaveStartDate: '2027-04-02', targetJoiningDate: '2027-04-01' }).success).toBe(false)
    expect(homeLeavePlanFormSchema.safeParse({ leaveStartDate: '2027-04-02', leaveEndDate: '2027-04-02' }).success).toBe(true)
    expect(await deleteHomeLeavePlan(db, plan.id)).toBe(true)
  })
})
