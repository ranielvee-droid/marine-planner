import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { makeTestDb, seedAssignment, seedPerson } from '@/test/utils'

import { confirmRestDay, deleteRestDay, fillRestDays, getRestDay, listRestDays, patchRestDay, restoreRestDays, saveRestDay } from './restDays'

let db: SqlJsDatabase
let personId: string
beforeEach(async () => {
  db = await makeTestDb()
  personId = (await seedPerson(db)).id
})
afterEach(() => db.close())

const NOON = () => '2026-12-10T12:00:00.000Z'
const watch = [
  { startMin: 480, endMin: 720 },
  { startMin: 1200, endMin: 1440 },
]

describe('rest_day', () => {
  it('saves a day once, tidies the work and keeps the comment when it is left out', async () => {
    const first = await saveRestDay(db, { personId, day: '2026-12-10', offsetMinutes: 480, work: [...watch, { startMin: 700, endMin: 780 }], comment: 'Arrival' }, NOON)
    expect(first.work).toEqual([
      { startMin: 480, endMin: 780 },
      { startMin: 1200, endMin: 1440 },
    ])
    expect(first.comment).toBe('Arrival')
    const again = await saveRestDay(db, { personId, day: '2026-12-10', offsetMinutes: 480, work: [] }, NOON)
    expect(again).toMatchObject({ id: first.id, work: [], comment: 'Arrival' })
    expect(await listRestDays(db, personId, '2026-12-01', '2026-12-31')).toEqual([again])
    expect((await saveRestDay(db, { personId, day: '2026-12-10', offsetMinutes: 480, work: [], comment: null }, NOON)).comment).toBeNull()
  })

  it('confirms a day by saving it only when the ship’s day has ended', async () => {
    // 12:00 UTC is 20:00 on the 10th at UTC+8, and 00:00 on the 11th at UTC+12.
    expect((await saveRestDay(db, { personId, day: '2026-12-09', offsetMinutes: 480, work: watch }, NOON)).confirmedAt).toBe(NOON())
    const today = await saveRestDay(db, { personId, day: '2026-12-10', offsetMinutes: 480, work: watch }, NOON)
    expect(today.confirmedAt).toBeNull()
    expect((await saveRestDay(db, { personId, day: '2026-12-10', offsetMinutes: 720, work: watch }, NOON)).confirmedAt).toBe(NOON())
    await expect(confirmRestDay(db, today.id, NOON)).rejects.toThrow('has not ended')
    const later = () => '2026-12-10T16:00:00.000Z'
    expect((await confirmRestDay(db, today.id, later)).confirmedAt).toBe(later())
    expect((await getRestDay(db, today.id))?.confirmedAt).toBe(later())
  })

  it('keeps a date repeated at the date line as two records, in time order', async () => {
    await saveRestDay(db, { personId, day: '2026-12-08', offsetMinutes: -720, work: watch }, NOON)
    const east = await saveRestDay(db, { personId, day: '2026-12-08', offsetMinutes: 720, work: [] }, NOON)
    const days = await listRestDays(db, personId, '2026-12-08', '2026-12-08')
    expect(days.map((d) => d.offsetMinutes)).toEqual([720, -720])
    await expect(saveRestDay(db, { id: east.id, personId, day: '2026-12-08', offsetMinutes: -720, work: [] }, NOON)).rejects.toThrow('already recorded')
    expect((await saveRestDay(db, { id: east.id, personId, day: '2026-12-08', offsetMinutes: 660, work: [] }, NOON)).offsetMinutes).toBe(660)
  })

  it('fills only the dates that have no record', async () => {
    await saveRestDay(db, { personId, day: '2026-12-02', offsetMinutes: 0, work: [{ startMin: 0, endMin: 60 }] }, NOON)
    const saved = await fillRestDays(
      db,
      ['2026-12-01', '2026-12-02', '2026-12-03'].map((day) => ({ personId, day, offsetMinutes: 60, work: watch })),
      NOON,
    )
    expect(saved.map((d) => d.day)).toEqual(['2026-12-01', '2026-12-03'])
    expect((await listRestDays(db, personId, '2026-12-02', '2026-12-02'))[0]?.work).toEqual([{ startMin: 0, endMin: 60 }])
  })

  it('a record that cannot be read is not a day of rest', async () => {
    const day = await saveRestDay(db, { personId, day: '2026-12-02', offsetMinutes: 0, work: watch }, NOON)
    for (const bad of ['', 'nonsense', '{}', '[{"startMin":600,"endMin":10}]', 'null']) {
      await db.run('UPDATE rest_day SET work_json = ? WHERE id = ?', [bad, day.id])
      expect((await getRestDay(db, day.id))?.work, bad).toBeNull()
    }
  })

  it('a remark or a clock change never confirms a plan and never touches the work', async () => {
    const early = () => '2026-12-09T12:00:00.000Z'
    const planned = await saveRestDay(db, { personId, day: '2026-12-09', offsetMinutes: 0, work: watch }, early)
    const later = await patchRestDay(db, planned.id, { comment: 'Cargo watch', offsetMinutes: 60 }, NOON)
    expect(later).toMatchObject({ comment: 'Cargo watch', offsetMinutes: 60, confirmedAt: null, work: watch })
    expect(await getRestDay(db, planned.id)).toEqual(later)
    // Work that cannot be read stays unreadable: it does not come back as a day of rest.
    await db.run("UPDATE rest_day SET work_json = 'x' WHERE id = ?", [planned.id])
    await patchRestDay(db, planned.id, { comment: null }, NOON)
    expect(await getRestDay(db, planned.id)).toMatchObject({ work: null, comment: null })
    // Moved to a clock at which the day is not over yet, a confirmed day waits again.
    const done = await saveRestDay(db, { personId, day: '2026-12-10', offsetMinutes: 720, work: watch }, NOON)
    expect(done.confirmedAt).toBe(NOON())
    expect((await patchRestDay(db, done.id, { offsetMinutes: 660 }, NOON)).confirmedAt).toBeNull()
    await saveRestDay(db, { personId, day: '2026-12-10', offsetMinutes: 0, work: [] }, NOON)
    await expect(patchRestDay(db, done.id, { offsetMinutes: 0 }, NOON)).rejects.toThrow('already recorded')
  })

  it('refuses impossible input', async () => {
    const base = { personId, day: '2026-12-02', offsetMinutes: 0, work: watch }
    await expect(saveRestDay(db, { ...base, day: '2026-02-30' })).rejects.toThrow()
    await expect(saveRestDay(db, { ...base, offsetMinutes: 900 })).rejects.toThrow()
    await expect(saveRestDay(db, { ...base, work: [{ startMin: 5, endMin: 5 }] })).rejects.toThrow()
    await expect(saveRestDay(db, { ...base, personId: 'nobody' })).rejects.toThrow()
  })

  it('deletes, and puts back exactly what was there', async () => {
    const { personId: owner, id: assignmentId } = await seedAssignment(db, { personId })
    const day = await saveRestDay(db, { personId: owner, assignmentId, day: '2026-12-02', offsetMinutes: 0, work: watch, comment: 'x' }, NOON)
    expect(await deleteRestDay(db, day.id)).toBe(true)
    expect(await deleteRestDay(db, day.id)).toBe(false)
    await restoreRestDays(db, [day])
    expect(await getRestDay(db, day.id)).toEqual(day)
  })
})
