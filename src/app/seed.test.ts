import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MemoryAttachmentStore } from '@/data/attachments/store'
import { findOrphans, verifyAttachmentFile } from '@/data/attachments/service'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import {
  getAllSettings,
  getCurrentAssignment,
  getFirstPerson,
  getPersonProfile,
  listAllAttachments,
  listBankAccounts,
  listCertificates,
  listEmployers,
  listHomeLeavePlans,
  listNextOfKin,
  listSeaServiceEntries,
  listExams,
  listQuizAnswers,
  listOwnQuestions,
  listStudyAnswers,
  listStudyStates,
} from '@/data/repositories'
import { certificateStatus, documentsForNextContract } from '@/domain/expiry'
import { topicProgress } from '@/domain/colregs/quiz'
import { examScore } from '@/domain/studyExam'
import { makeTestDb } from '@/test/utils'
import { DEMO_BANK_ACCOUNT_NUMBER, seedDemo } from './seed'

const NOW = '2026-12-13T08:00:00.000Z'
const TODAY = '2026-12-13'
let db: SqlJsDatabase
let files: MemoryAttachmentStore

beforeEach(async () => {
  db = await makeTestDb()
  files = new MemoryAttachmentStore()
  expect(await seedDemo(db, () => NOW, { attachmentStore: files })).toEqual({ seeded: true })
})
afterEach(async () => {
  await db.close()
})

describe('demo seed (Phase 2)', () => {
  it('creates the fictional profile, contacts, employers and bank account', async () => {
    const person = await getFirstPerson(db)
    const id = person?.id ?? ''
    expect(person?.fullName).toBe('Sample Officer')
    expect(await getPersonProfile(db, id)).toMatchObject({ nationality: 'Filipino', crewId: 'CREW-000000', shoeSize: '42' })
    expect(await listNextOfKin(db, id)).toHaveLength(1)
    expect((await listEmployers(db, id)).map((e) => e.kind).sort()).toEqual(['agency', 'principal'])
    expect((await listBankAccounts(db, id))[0]?.accountNumber).toBe(DEMO_BANK_ACCOUNT_NUMBER)
    expect(await listSeaServiceEntries(db, id)).toHaveLength(2)
    const contract = await getCurrentAssignment(db, id)
    expect((await listHomeLeavePlans(db, id))[0]?.assignmentId).toBe(contract?.id)
    expect((await getAllSettings(db)).seaService.targetMonths).toBe(12)
  })

  it('covers every category and status the screens need', async () => {
    const id = (await getFirstPerson(db))?.id ?? ''
    const all = await listCertificates(db, id, { includeSuperseded: true })
    const current = all.filter((c) => !c.supersededById)
    expect(all.length).toBe(15)
    expect(current.length).toBe(14)
    expect(new Set(current.map((c) => c.category))).toEqual(new Set(['identity', 'competency', 'stcw', 'medical', 'company']))
    const alerts = (await getAllSettings(db)).alerts
    const statuses = current.map((c) => certificateStatus(c, TODAY, alerts).status)
    expect(statuses.filter((s) => s === 'expired')).toHaveLength(1)
    expect(statuses.filter((s) => s === 'expiring_soon')).toHaveLength(2)
    expect(statuses.filter((s) => s === 'no_expiry')).toHaveLength(1)
    expect(current.filter((c) => c.workflow === 'in_renewal')).toHaveLength(1)
    expect(all.filter((c) => c.supersededById)).toHaveLength(1)
    // The passport is valid today but fails the next-contract check under the 6-month rule.
    const contract = await getCurrentAssignment(db, id)
    const issues = documentsForNextContract(current, contract?.plannedSignOffDate ?? '', { today: TODAY })
    expect(issues.find((i) => i.certificate.typeKey === 'passport')?.reason).toBe('six_month_rule')
    const passport = current.find((c) => c.typeKey === 'passport')
    expect(passport && certificateStatus(passport, TODAY, alerts).status).toBe('valid')
  })

  it('writes placeholder scans whose files match their rows, with no orphans', async () => {
    const rows = await listAllAttachments(db)
    expect(rows.filter((r) => r.ownerTable === 'certificate')).toHaveLength(4)
    expect(rows.filter((r) => r.ownerTable === 'person' && r.kind === 'photo')).toHaveLength(1)
    for (const row of rows) expect(await verifyAttachmentFile(db, files, row.id)).toBe(true)
    expect(await findOrphans(db, files)).toEqual({ rowsWithoutOwner: [], filesWithoutRow: [], rowsWithoutFile: [] })
    expect(rows.every((r) => r.mime === 'image/png')).toBe(true)
  })

  it('never uses real-looking personal data', async () => {
    const dump = JSON.stringify(await db.query('SELECT * FROM certificate')) + JSON.stringify(await db.query('SELECT * FROM person_profile'))
    expect(dump).not.toMatch(/@(?!example\.com)/)
    expect(dump).toContain('P0000000A')
  })

  it('is idempotent', async () => {
    expect(await seedDemo(db, () => NOW, { attachmentStore: files })).toEqual({ seeded: false })
    expect((await listAllAttachments(db)).length).toBe(files.files.size)
  })
})

describe('demo seed: the ship', () => {
  it('has the demo ship with its particulars and the current contract, and no ship register', async () => {
    const person = await getFirstPerson(db)
    const contract = await getCurrentAssignment(db, person!.id)
    const ships = await db.query<{ name: string; imo: string; grt: number; kw: number }>('SELECT name, imo, grt, kw FROM ship')
    expect(ships).toEqual([{ name: 'MV Example Carrier', imo: '9074729', grt: 32000, kw: 9000 }])
    expect(contract?.isCurrent).toBe(true)
    const owners = new Set((await listAllAttachments(db)).map((a) => a.ownerTable))
    expect([...owners].sort()).toEqual(['certificate', 'person'])
    const settings = await getAllSettings(db)
    expect(settings).not.toHaveProperty('shipAlerts')
  })
})

describe('demo seed: exam study', () => {
  it('has a month of answers, own questions, and something left to do today', async () => {
    const id = (await getFirstPerson(db))!.id
    expect(await listOwnQuestions(db, id)).toHaveLength(2)
    const answers = await listStudyAnswers(db, id, '2026-01-01')
    expect(answers.length).toBeGreaterThan(100)
    expect(answers.some((a) => a.day === TODAY)).toBe(false)
    const states = await listStudyStates(db, id)
    expect(states.some((s) => s.step >= 4)).toBe(true)
    expect(states.some((s) => s.due <= TODAY)).toBe(true)
  })

  it('has four marked mock exams of three kinds, passed and not passed, and none running', async () => {
    const exams = await listExams(db, (await getFirstPerson(db))!.id)
    expect(exams.map((e) => [e.kind, e.items.length])).toEqual([['full', 60], ['subject', 20], ['full', 60], ['short', 30]])
    expect(exams.every((e) => e.finishedAt !== null)).toBe(true)
    expect(new Set(exams.map((e) => examScore(e).passed))).toEqual(new Set([true, false]))
  })
})

describe('demo seed: COLREGs quiz', () => {
  it('has five rounds, better at the end than at the start, and topics left to learn', async () => {
    const answers = await listQuizAnswers(db, (await getFirstPerson(db))!.id)
    expect(answers).toHaveLength(50)
    expect(answers.every((a) => a.day < TODAY)).toBe(true)
    const progress = topicProgress(answers)
    expect(progress.some((p) => p.known > 0)).toBe(true)
    expect(progress.some((p) => p.fresh > 0)).toBe(true)
  })
})

describe('fresh variant (?seed=fresh)', () => {
  it('creates the person, ship and contract but no documents, scans or Me records', async () => {
    const fresh = await makeTestDb()
    const store = new MemoryAttachmentStore()
    expect(await seedDemo(fresh, () => NOW, { attachmentStore: store, meData: false })).toEqual({ seeded: true })
    const person = await getFirstPerson(fresh)
    expect(person?.fullName).toBe('Sample Officer')
    expect(await listCertificates(fresh, person!.id, { includeSuperseded: true })).toEqual([])
    expect(await listStudyStates(fresh, person!.id)).toEqual([])
    expect(await listAllAttachments(fresh)).toEqual([])
    expect(store.files.size).toBe(0)
    await fresh.close()
  })
})
