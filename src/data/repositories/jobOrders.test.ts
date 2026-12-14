import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { sha256Hex } from '@/data/backup/crypto'
import { createBackup, dumpTables } from '@/data/backup/export'
import { DATA_ENTRY, MANIFEST_ENTRY, type Manifest } from '@/data/backup/format'
import { restoreBackup } from '@/data/backup/import'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { NotFoundError, ValidationError } from '@/domain/errors'
import type { JobOrderRow } from '@/domain/types'
import { makeTestDb, seedAssignment, seedPerson } from '@/test/utils'

import { createAssignment, deleteAssignment } from './assignments'
import {
  createJobOrder,
  deleteJobOrder,
  getJobOrder,
  listJobOrders,
  listJobOrdersInScope,
  listJobOrdersWithReminders,
  recentGivenBy,
  requireJobOrder,
  rowToJobOrder,
  setJobOrderStatus,
  updateJobOrder,
} from './jobOrders'

let db: SqlJsDatabase
const NOW = '2026-12-14T08:00:00.000Z'
const now = (): string => NOW
const UTC8 = 8 * 60

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

describe('jobOrdersRepo', () => {
  it('creates a job from typed ship time and stores the UTC instant plus the offset used', async () => {
    const contract = await seedAssignment(db)
    const job = await createJobOrder(
      db,
      { personId: contract.personId, assignmentId: contract.id, title: '  Check the pilot ladder  ', givenBy: '  Chief   Mate ', due: { date: '14/12/2026', time: '1430', offsetMinutes: UTC8 } },
      now,
    )
    expect(job).toMatchObject({
      title: 'Check the pilot ladder',
      givenBy: 'Chief Mate',
      status: 'to_do',
      doneAt: null,
      reminder: 'none',
      priority: 'normal',
      start: null,
      due: { at: '2026-12-14T06:30:00.000Z', offsetMinutes: UTC8, hasTime: true },
      createdAt: NOW,
    })
    const row = await db.query<Record<string, unknown>>('SELECT due_at, due_offset_min, due_has_time FROM job_order WHERE id = ?', [job.id])
    expect(row).toEqual([{ due_at: '2026-12-14T06:30:00.000Z', due_offset_min: 480, due_has_time: 1 }])
    expect(await getJobOrder(db, job.id)).toEqual(job)
  })

  it('reads dates and times liberally (Postel) and refuses what it cannot read', async () => {
    const person = await seedPerson(db)
    const forms: Array<[string, string | null, string, boolean]> = [
      ['2026-12-14', '14:30', '2026-12-14T14:30:00.000Z', true],
      ['20261214', '14.30', '2026-12-14T14:30:00.000Z', true],
      ['14 Dec 2026', '2:30 pm', '2026-12-14T14:30:00.000Z', true],
      ['Dec 14, 2026', '0930', '2026-12-14T09:30:00.000Z', true],
      ['14-12-2026', null, '2026-12-14T00:00:00.000Z', false],
      ['14.12.2026', '', '2026-12-14T00:00:00.000Z', false],
    ]
    for (const [date, time, at, hasTime] of forms) {
      const job = await createJobOrder(db, { personId: person.id, title: 'x', due: { date, time, offsetMinutes: 0 } })
      expect(job.due, `${date} ${time}`).toEqual({ at, offsetMinutes: 0, hasTime })
    }
    for (const [date, time] of [
      ['31/02/2026', '10:00'],
      ['next Tuesday', null],
      ['2026-12-14', '24:00'],
      ['2026-12-14', '14:60'],
      ['2026-12-14', '13 pm'],
      ['14/12/26', null],
    ] as const) {
      await expect(createJobOrder(db, { personId: person.id, title: 'x', due: { date, time, offsetMinutes: 0 } }), `${date} ${time}`).rejects.toBeInstanceOf(ValidationError)
    }
  })

  it('accepts a stored moment as is, and validates the shape strictly', async () => {
    const person = await seedPerson(db)
    const job = await createJobOrder(db, { personId: person.id, title: 'x', due: { at: '2026-12-14T06:30:00+08:00', offsetMinutes: UTC8, hasTime: true } })
    expect(job.due.at).toBe('2026-12-13T22:30:00.000Z')
    const bad: unknown[] = [
      { personId: person.id, title: 'x' },
      { personId: person.id, title: 'x', due: { date: '2026-12-14', offsetMinutes: 15 * 60 } },
      { personId: person.id, title: 'x'.repeat(201), due: { date: '2026-12-14', offsetMinutes: 0 } },
      { personId: person.id, title: 'x', due: { date: '2026-12-14', offsetMinutes: 0 }, status: 'started' },
      { personId: person.id, title: 'x', due: { date: '2026-12-14', offsetMinutes: 0 }, reminder: 'week_before' },
      { personId: person.id, title: 'x', due: { date: '2026-12-14', offsetMinutes: 0 }, priority: 'urgent' },
      { personId: person.id, title: 'x', due: { at: 'yesterday', offsetMinutes: 0, hasTime: true } },
      { personId: '', title: 'x', due: { date: '2026-12-14', offsetMinutes: 0 } },
    ]
    for (const input of bad) await expect(createJobOrder(db, input as never)).rejects.toBeInstanceOf(ValidationError)
  })

  it('refuses a start after the due moment, and a contract of another person', async () => {
    const mine = await seedAssignment(db)
    const theirs = await seedAssignment(db)
    const base = { personId: mine.personId, title: 'x', due: { date: '2026-12-14', time: '10:00', offsetMinutes: 0 } }
    await expect(createJobOrder(db, { ...base, start: { date: '2026-12-14', time: '11:00', offsetMinutes: 0 } })).rejects.toThrow(/start: after the due date/)
    // A whole-day due lasts to the end of that day.
    expect(await createJobOrder(db, { ...base, due: { date: '2026-12-14', offsetMinutes: 0 }, start: { date: '2026-12-14', time: '23:00', offsetMinutes: 0 } })).toBeTruthy()
    await expect(createJobOrder(db, { ...base, assignmentId: theirs.id })).rejects.toThrow(/another person/)
    await expect(createJobOrder(db, { ...base, assignmentId: 'nope' })).rejects.toThrow(/no such contract/)
    const job = await createJobOrder(db, base)
    await expect(updateJobOrder(db, job.id, { start: { date: '2026-12-15', offsetMinutes: 0 } })).rejects.toBeInstanceOf(ValidationError)
    await expect(updateJobOrder(db, 'missing', { title: 'y' })).rejects.toBeInstanceOf(NotFoundError)
  })

  it('stamps done_at when marked done and clears it when reopened; one tap per change', async () => {
    const person = await seedPerson(db)
    const job = await createJobOrder(db, { personId: person.id, title: 'x', due: { date: '2026-12-14', offsetMinutes: 0 } }, now)
    const started = await setJobOrderStatus(db, job.id, 'in_progress', () => '2026-12-14T09:00:00.000Z')
    expect(started).toMatchObject({ status: 'in_progress', doneAt: null })
    const done = await setJobOrderStatus(db, job.id, 'done', () => '2026-12-14T10:00:00.000Z')
    expect(done).toMatchObject({ status: 'done', doneAt: '2026-12-14T10:00:00.000Z', updatedAt: '2026-12-14T10:00:00.000Z' })
    // Saving another field keeps the done time.
    expect((await updateJobOrder(db, job.id, { notes: 'n' }, () => '2026-12-14T11:00:00.000Z')).doneAt).toBe('2026-12-14T10:00:00.000Z')
    // An explicit done time wins (corrected afterwards).
    expect((await updateJobOrder(db, job.id, { doneAt: '2026-12-14T09:45:00.000Z' })).doneAt).toBe('2026-12-14T09:45:00.000Z')
    const reopened = await setJobOrderStatus(db, job.id, 'to_do')
    expect(reopened).toMatchObject({ status: 'to_do', doneAt: null })
    // Created as done: stamped.
    expect((await createJobOrder(db, { personId: person.id, title: 'y', status: 'done', due: { date: '2026-12-13', offsetMinutes: 0 } }, now)).doneAt).toBe(NOW)
  })

  it('updates fields, clears the start and deletes', async () => {
    const person = await seedPerson(db)
    const job = await createJobOrder(db, {
      personId: person.id,
      title: 'x',
      due: { date: '2026-12-16', time: '17:00', offsetMinutes: 0 },
      start: { date: '2026-12-14', time: '09:00', offsetMinutes: 0 },
    })
    expect(job.start).toEqual({ at: '2026-12-14T09:00:00.000Z', offsetMinutes: 0, hasTime: true })
    const updated = await updateJobOrder(db, job.id, { title: 'Correct the charts', details: 'd', givenBy: '', reminder: 'day_before', priority: 'high', start: null })
    expect(updated).toMatchObject({ title: 'Correct the charts', details: 'd', givenBy: null, reminder: 'day_before', priority: 'high', start: null })
    expect(await deleteJobOrder(db, job.id)).toBe(true)
    expect(await deleteJobOrder(db, job.id)).toBe(false)
    await expect(requireJobOrder(db, job.id)).rejects.toBeInstanceOf(NotFoundError)
  })

  it('jobs follow contracts: the calendar shows the current contract and untied jobs; a deleted contract keeps its jobs', async () => {
    const contract = await seedAssignment(db)
    const personId = contract.personId
    const older = await createAssignment(db, { personId, shipId: contract.shipId, rank: 'Third Officer', isCurrent: false })
    const due = { date: '2026-12-14', offsetMinutes: 0 }
    const here = await createJobOrder(db, { personId, assignmentId: contract.id, title: 'here', due })
    const loose = await createJobOrder(db, { personId, title: 'loose', due })
    const before = await createJobOrder(db, { personId, assignmentId: older.id, title: 'last ship', due })
    expect((await listJobOrdersInScope(db, personId, contract.id)).map((j) => j.title).sort()).toEqual(['here', 'loose'])
    expect((await listJobOrdersInScope(db, personId, null)).map((j) => j.title)).toEqual(['loose'])
    expect(await listJobOrders(db, personId)).toHaveLength(3)
    await deleteAssignment(db, older.id)
    expect((await getJobOrder(db, before.id))?.assignmentId).toBeNull()
    expect((await getJobOrder(db, here.id))?.assignmentId).toBe(contract.id)
    expect(loose.assignmentId).toBeNull()
  })

  it('lists only open jobs with a reminder for the notification planner', async () => {
    const person = await seedPerson(db)
    const due = { date: '2026-12-14', offsetMinutes: 0 }
    await createJobOrder(db, { personId: person.id, title: 'none', due })
    const withReminder = await createJobOrder(db, { personId: person.id, title: 'remind', due, reminder: 'at_due' })
    await createJobOrder(db, { personId: person.id, title: 'done', due, reminder: 'at_due', status: 'done' })
    expect((await listJobOrdersWithReminders(db)).map((j) => j.id)).toEqual([withReminder.id])
  })

  it('suggests recent "Given by" names, newest first, without repeats', async () => {
    const person = await seedPerson(db)
    const due = { date: '2026-12-14', offsetMinutes: 0 }
    await createJobOrder(db, { personId: person.id, title: 'a', givenBy: 'Master', due }, () => '2026-12-10T00:00:00.000Z')
    await createJobOrder(db, { personId: person.id, title: 'b', givenBy: 'chief mate', due }, () => '2026-12-11T00:00:00.000Z')
    await createJobOrder(db, { personId: person.id, title: 'c', givenBy: 'Chief Mate', due }, () => '2026-12-12T00:00:00.000Z')
    await createJobOrder(db, { personId: person.id, title: 'd', due }, () => '2026-12-13T00:00:00.000Z')
    expect(await recentGivenBy(db, person.id)).toEqual(['Chief Mate', 'Master'])
    expect(await recentGivenBy(db, person.id, 1)).toEqual(['Chief Mate'])
    expect(await recentGivenBy(db, 'nobody')).toEqual([])
  })
})

describe('job orders: adversarial input and damaged rows', () => {
  it('stores hostile text as data (SQL, markup, unicode) and reads it back unchanged', async () => {
    const person = await seedPerson(db)
    const hostile = ["Robert'); DROP TABLE job_order;--", '<img src=x onerror=alert(1)>', '‮reversed', '⚓ Anchor watch 錨', '\u0000nul']
    for (const title of hostile) {
      const job = await createJobOrder(db, { personId: person.id, title, notes: title, givenBy: title.slice(0, 100), due: { date: '2026-12-14', offsetMinutes: 0 } })
      expect((await getJobOrder(db, job.id))?.title).toBe(title.trim())
    }
    expect(await listJobOrders(db, person.id)).toHaveLength(hostile.length)
  })

  it('reads a hand-edited row with safe values instead of failing', async () => {
    const person = await seedPerson(db)
    await db.run(
      `INSERT INTO job_order (id, person_id, title, due_at, due_offset_min, due_has_time, start_at, start_offset_min, status, reminder, priority, done_at, created_at, updated_at)
       VALUES ('j1', ?, 'x', 'not a date', 99999, 7, 'garbage', 'abc', 'started', 'hourly', 'urgent', 'never', '2026-12-01T00:00:00.000Z', 't')`,
      [person.id],
    )
    const job = await requireJobOrder(db, 'j1')
    expect(job).toMatchObject({
      status: 'to_do',
      reminder: 'none',
      priority: 'normal',
      doneAt: null,
      start: null,
      due: { at: '2026-12-01T00:00:00.000Z', offsetMinutes: 14 * 60, hasTime: false },
    })
    const [row] = await db.query<JobOrderRow>('SELECT * FROM job_order')
    expect(rowToJobOrder({ ...row!, title: null as unknown as string }).title).toBe('')
  })
})

describe('job orders in a backup', () => {
  async function backupBytes(): Promise<Uint8Array> {
    return (await createBackup(db, { kind: 'manual', appVersion: '0.1.0', device: { id: 'd', name: 'Tablet' }, now: () => new Date(NOW) })).bytes
  }

  it('round trip: every job order comes back exactly, with its contract link', async () => {
    const contract = await seedAssignment(db)
    await createJobOrder(db, {
      personId: contract.personId,
      assignmentId: contract.id,
      title: 'Prepare the passage plan',
      details: 'Berth to berth',
      givenBy: 'Master',
      start: { date: '2026-12-14', time: '08:00', offsetMinutes: UTC8 },
      due: { date: '2026-12-15', time: '15:00', offsetMinutes: UTC8 },
      reminder: 'hour_before',
      priority: 'high',
      notes: 'n',
    })
    await createJobOrder(db, { personId: contract.personId, title: 'Done one', status: 'done', due: { date: '2026-12-13', offsetMinutes: 0 } })
    const before = await dumpTables(db)
    expect(before.job_order).toHaveLength(2)
    const bytes = await backupBytes()
    await db.run('DELETE FROM job_order')
    await restoreBackup(db, bytes)
    expect(await dumpTables(db)).toEqual(before)
  })

  it('a backup made before schema v5 (no job orders) restores cleanly and leaves no job orders', async () => {
    const person = await seedPerson(db)
    const bytes = await backupBytes()
    const zip = unzipSync(bytes)
    const data = JSON.parse(strFromU8(zip[DATA_ENTRY] as Uint8Array)) as { schemaVersion: number; tables: Record<string, unknown[]> }
    delete data.tables.job_order
    data.schemaVersion = 4
    const dataBytes = strToU8(JSON.stringify(data))
    const manifest = JSON.parse(strFromU8(zip[MANIFEST_ENTRY] as Uint8Array)) as Manifest
    manifest.schemaVersion = 4
    delete manifest.counts.job_order
    manifest.dataSha256 = await sha256Hex(dataBytes)
    const v4 = zipSync({ ...zip, [DATA_ENTRY]: dataBytes, [MANIFEST_ENTRY]: strToU8(JSON.stringify(manifest)) })
    await createJobOrder(db, { personId: person.id, title: 'made after the backup', due: { date: '2026-12-14', offsetMinutes: 0 } })
    await restoreBackup(db, v4)
    expect(await listJobOrders(db, person.id)).toEqual([])
    expect(await db.query('SELECT full_name FROM person')).toEqual([{ full_name: 'Test Officer' }])
  })
})
