import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { ValidationError } from '@/domain/errors'
import { makeTestDb, seedAssignment, seedPerson } from '@/test/utils'

import { createNavLogEntry, deleteNavLogEntry, getNavLogEntry, listNavLog, requireNavLogEntry, updateNavLogNotes } from './navLog'

let db: SqlJsDatabase
const NOW = '2026-12-14T10:00:00.000Z'

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

const sight = {
  kind: 'sight' as const,
  observedAt: '2026-06-21T08:30:00.000Z',
  lat: 36.333333,
  lon: -15.5,
  body: 'sun',
  inputs: { hs: 30.4433, limb: 'lower', heightOfEyeM: 15, indexErrorMin: 1.2 },
  results: { hc: 30.4767, zn: 81.9, ho: 30.5467, interceptNm: 4.13, direction: 'toward' },
  steps: [{ key: 'hc', label: 'Calculated altitude Hc', value: '30° 28.6′', num: 30.4767, unit: 'deg' }],
  warnings: [],
}

describe('navLog repository', () => {
  it('creates, reads back and lists entries newest first, filtered by kind', async () => {
    const person = await seedPerson(db)
    const a = await createNavLogEntry(db, { ...sight, personId: person.id }, () => NOW)
    const b = await createNavLogEntry(db, { ...sight, kind: 'fix', body: null, observedAt: '2026-06-22T08:30:00.000Z', personId: person.id }, () => NOW)
    expect(await getNavLogEntry(db, a.id)).toEqual(a)
    expect(a).toMatchObject({ kind: 'sight', body: 'sun', lat: 36.333333, lon: -15.5, notes: null, createdAt: NOW })
    expect((await listNavLog(db)).map((e) => e.id)).toEqual([b.id, a.id])
    expect((await listNavLog(db, { kind: 'sight' })).map((e) => e.id)).toEqual([a.id])
    expect((await listNavLog(db, { personId: person.id, limit: 1 })).map((e) => e.id)).toEqual([b.id])
  })

  it('saves without a person (before onboarding) and keeps steps as data', async () => {
    const e = await createNavLogEntry(db, sight, () => NOW)
    expect(e.personId).toBeNull()
    expect((await requireNavLogEntry(db, e.id)).steps).toEqual(sight.steps)
  })

  it('refuses invalid input and unknown owners', async () => {
    await expect(createNavLogEntry(db, { ...sight, kind: 'nope' as 'sight' })).rejects.toBeInstanceOf(ValidationError)
    await expect(createNavLogEntry(db, { ...sight, lat: 91 })).rejects.toBeInstanceOf(ValidationError)
    await expect(createNavLogEntry(db, { ...sight, observedAt: 'yesterday' })).rejects.toBeInstanceOf(ValidationError)
    await expect(createNavLogEntry(db, { ...sight, personId: 'nobody' })).rejects.toBeInstanceOf(ValidationError)
    const other = await seedAssignment(db)
    const me = await seedPerson(db, { fullName: 'Someone Else' })
    await expect(createNavLogEntry(db, { ...sight, personId: me.id, assignmentId: other.id })).rejects.toThrow(/another person/)
  })

  it('reads damaged rows with safe values', async () => {
    await db.run(
      "INSERT INTO nav_log (id, kind, observed_at, lat, lon, inputs_json, results_json, steps_json, warnings_json, created_at, updated_at) VALUES ('x', 'weird', 'not a date', 200, 'abc', '[', '{\"a\": {\"b\": 1}, \"c\": 2}', '[{\"key\": 1}, {\"key\": \"ok\", \"label\": \"L\", \"value\": \"V\"}]', '[1, \"w\"]', '2026-01-01T00:00:00.000Z', 't')",
    )
    const e = await requireNavLogEntry(db, 'x')
    expect(e).toMatchObject({ kind: 'sight', observedAt: '2026-01-01T00:00:00.000Z', lat: null, lon: null, inputs: {}, results: { c: 2 }, warnings: ['w'] })
    expect(e.steps).toEqual([{ key: 'ok', label: 'L', value: 'V' }])
  })

  it('updates notes only, and deletes', async () => {
    const e = await createNavLogEntry(db, sight, () => NOW)
    const noted = await updateNavLogNotes(db, e.id, 'Sample note', () => '2026-12-15T00:00:00.000Z')
    expect(noted).toMatchObject({ notes: 'Sample note', updatedAt: '2026-12-15T00:00:00.000Z', results: e.results })
    expect(await deleteNavLogEntry(db, e.id)).toBe(true)
    expect(await deleteNavLogEntry(db, e.id)).toBe(false)
    await expect(updateNavLogNotes(db, e.id, 'x')).rejects.toThrow(/not found/)
  })
})
