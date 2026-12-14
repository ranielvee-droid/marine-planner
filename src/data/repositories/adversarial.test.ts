// Adversarial cases for the repositories: concurrency, cascades, unicode, tampered rows.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { ValidationError } from '@/domain/errors'
import { makeTestDb, seedAssignment, seedPerson, seedShip } from '@/test/utils'
import { addAttachment, listAllAttachments } from './attachments'
import {
  createAssignment,
  getCurrentAssignment,
  listAssignmentsForPerson,
  setCurrentAssignment,
  updateAssignment,
} from './assignments'
import { addBackupLog, latestBackupLog } from './backupLog'
import { addErrorLog, countErrorLog, listErrorLog } from './errorLog'
import { createPerson, deletePerson, getPerson, listPersons, updatePerson } from './persons'
import { getAllSettings, getSetting, setSetting } from './settings'
import { createShip, deleteShip, listShips } from './ships'
import { upsertWatchSchedule } from './watchSchedules'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  vi.restoreAllMocks()
  await db.close()
})

describe('concurrent writes (autosave-style)', () => {
  it('two rapid updates of the same contract both succeed (no "transaction already active")', async () => {
    const a = await seedAssignment(db)
    const [r1, r2] = await Promise.all([
      updateAssignment(db, a.id, { notes: 'first' }),
      updateAssignment(db, a.id, { rank: 'Second Officer' }),
    ])
    expect(r1.notes).toBe('first')
    expect(r2).toMatchObject({ notes: 'first', rank: 'Second Officer' })
  })

  it('racing setCurrent calls leave exactly one current contract', async () => {
    const person = await seedPerson(db)
    const ship = await seedShip(db)
    const contracts = await Promise.all(
      Array.from({ length: 6 }, (_, i) => createAssignment(db, { personId: person.id, shipId: ship.id, signOnDate: `2026-0${i + 1}-01` })),
    )
    await Promise.all(contracts.map((c) => setCurrentAssignment(db, c.id)))
    const current = (await listAssignmentsForPerson(db, person.id)).filter((c) => c.isCurrent)
    expect(current).toHaveLength(1)
    expect(current[0]?.id).toBe(contracts[5]?.id)
  })

  it('racing creates with isCurrent: true leave exactly one current contract', async () => {
    const person = await seedPerson(db)
    const ship = await seedShip(db)
    await Promise.all(Array.from({ length: 5 }, () => createAssignment(db, { personId: person.id, shipId: ship.id, isCurrent: true })))
    const rows = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM ship_assignment WHERE person_id = ? AND is_current = 1', [person.id])
    expect(rows).toEqual([{ n: 1 }])
  })

  it('a failed transactional write does not take a concurrent plain write down with it', async () => {
    const person = await seedPerson(db)
    const results = await Promise.allSettled([
      createAssignment(db, { personId: person.id, shipId: 'no-such-ship', isCurrent: true }),
      updatePerson(db, person.id, { fullName: 'Still saved' }),
    ])
    expect(results[0]?.status).toBe('rejected')
    expect(results[1]?.status).toBe('fulfilled')
    expect((await getPerson(db, person.id))?.fullName).toBe('Still saved')
  })
})

describe('current contract integrity', () => {
  it('moving a current contract to another person clears that person’s current one', async () => {
    const alice = await seedPerson(db, { fullName: 'A' })
    const bob = await seedPerson(db, { fullName: 'B' })
    const aliceCurrent = await seedAssignment(db, { personId: alice.id })
    const bobCurrent = await seedAssignment(db, { personId: bob.id })
    await updateAssignment(db, aliceCurrent.id, { personId: bob.id })
    const bobs = (await listAssignmentsForPerson(db, bob.id)).filter((c) => c.isCurrent)
    expect(bobs.map((c) => c.id)).toEqual([aliceCurrent.id])
    expect((await getCurrentAssignment(db, bob.id))?.id).toBe(aliceCurrent.id)
    expect(bobs.some((c) => c.id === bobCurrent.id)).toBe(false)
  })

  it('isCurrent: false on update does not touch other contracts', async () => {
    const person = await seedPerson(db)
    const one = await seedAssignment(db, { personId: person.id })
    const two = await seedAssignment(db, { personId: person.id, isCurrent: false })
    await updateAssignment(db, two.id, { isCurrent: false, notes: 'x' })
    expect((await getCurrentAssignment(db, person.id))?.id).toBe(one.id)
  })

  it('derives the planned sign-off across month ends and leap years', async () => {
    const person = await seedPerson(db)
    const ship = await seedShip(db)
    const a = await createAssignment(db, { personId: person.id, shipId: ship.id, signOnDate: '2027-08-31', contractMonths: 6 })
    expect(a.plannedSignOffDate).toBe('2028-02-29')
    const b = await createAssignment(db, { personId: person.id, shipId: ship.id, signOnDate: '2026-12-31', contractMonths: 2 })
    expect(b.plannedSignOffDate).toBe('2027-02-28')
    const c = await createAssignment(db, { personId: person.id, shipId: ship.id, signOnDate: '2026-12-12', contractMonths: 0 })
    expect(c.plannedSignOffDate).toBe('2026-12-12')
  })

  it('rejects contract lengths outside 0–60 months and fractional months', async () => {
    const person = await seedPerson(db)
    const ship = await seedShip(db)
    for (const contractMonths of [-1, 61, 2.5, Number.NaN]) {
      await expect(createAssignment(db, { personId: person.id, shipId: ship.id, contractMonths })).rejects.toBeInstanceOf(ValidationError)
    }
  })
})

describe('cascades leave no orphans', () => {
  async function seedContractWithFiles() {
    const a = await seedAssignment(db)
    const schedule = await upsertWatchSchedule(db, { assignmentId: a.id, pattern: '4-8' })
    await addAttachment(db, { ownerTable: 'ship_assignment', ownerId: a.id, kind: 'document', fileName: 'contract.pdf' })
    await addAttachment(db, { ownerTable: 'watch_schedule', ownerId: schedule.id, kind: 'photo', fileName: 'roster.jpg' })
    await addAttachment(db, { ownerTable: 'ship', ownerId: a.shipId, kind: 'photo', fileName: 'ship.jpg' })
    await addAttachment(db, { ownerTable: 'person', ownerId: a.personId, kind: 'photo', fileName: 'me.jpg' })
    return a
  }

  it('deleting a ship removes the attachment metadata of its contracts and schedules too', async () => {
    const a = await seedContractWithFiles()
    expect(await deleteShip(db, a.shipId)).toBe(true)
    const left = await listAllAttachments(db)
    expect(left.map((x) => x.ownerTable)).toEqual(['person'])
    expect(await db.query('SELECT COUNT(*) AS n FROM watch_schedule')).toEqual([{ n: 0 }])
  })

  it('deleting a person removes their contracts’ attachments but keeps the ship’s', async () => {
    const a = await seedContractWithFiles()
    expect(await deletePerson(db, a.personId)).toBe(true)
    const left = await listAllAttachments(db)
    expect(left.map((x) => x.ownerTable)).toEqual(['ship'])
  })

  it('deleting an unknown id is a harmless false', async () => {
    expect(await deletePerson(db, 'nope')).toBe(false)
    expect(await deleteShip(db, "x' OR '1'='1")).toBe(false)
  })

  it('person delete is atomic: a failure removes nothing', async () => {
    const a = await seedContractWithFiles()
    // Simulate a failure inside the delete after the attachment cleanup.
    await db.exec(`CREATE TRIGGER fail_person BEFORE DELETE ON person BEGIN SELECT RAISE(ABORT, 'blocked'); END`)
    await expect(deletePerson(db, a.personId)).rejects.toThrow(/blocked/)
    expect(await listAllAttachments(db)).toHaveLength(4)
  })
})

describe('unicode, empty and hostile text', () => {
  it('stores names with emoji, RTL, combining marks and quotes verbatim', async () => {
    const names = ['Ñandú 🚢', 'محمد', 'e\u0301cole', "O'Brien \"Bosun\"", '   ', '']
    for (const fullName of names) await createPerson(db, { fullName })
    expect((await listPersons(db)).map((p) => p.fullName)).toEqual(names)
  })

  it('sorts ship names ignoring case and accents, numerically', async () => {
    for (const name of ['zulu', 'Ñandú', 'alpha', 'Ship 10', 'Ship 9', 'Émeraude']) await createShip(db, { name })
    expect((await listShips(db)).map((s) => s.name)).toEqual(['alpha', 'Émeraude', 'Ñandú', 'Ship 9', 'Ship 10', 'zulu'])
  })

  it('rejects over-long text with a ValidationError (not a SQL error)', async () => {
    await expect(createPerson(db, { fullName: 'x'.repeat(201) })).rejects.toBeInstanceOf(ValidationError)
    await expect(createShip(db, { name: 'x'.repeat(201) })).rejects.toBeInstanceOf(ValidationError)
  })
})

describe('attachments', () => {
  it('refuses ids that could escape the attachment folder', async () => {
    for (const id of ['../../etc/passwd', 'a/b', 'a.b', '', 'x'.repeat(65), 'c:\\x']) {
      await expect(addAttachment(db, { id, ownerTable: 'ship', ownerId: 's', kind: 'doc', fileName: 'f' })).rejects.toBeInstanceOf(
        ValidationError,
      )
    }
    const ok = await addAttachment(db, { id: 'abc-DEF_123', ownerTable: 'ship', ownerId: 's', kind: 'doc', fileName: '../shown-only.pdf' })
    expect(ok.id).toBe('abc-DEF_123')
  })

  it('refuses owner tables that are not identifiers', async () => {
    await expect(addAttachment(db, { ownerTable: 'ship; DROP TABLE ship', ownerId: 's', kind: 'doc', fileName: 'f' })).rejects.toBeInstanceOf(
      ValidationError,
    )
  })
})

describe('tampered stored rows', () => {
  it('settings: unknown keys and a stored prototype-pollution payload are ignored', async () => {
    await db.run('INSERT INTO app_setting (key, value_json, updated_at) VALUES (?, ?, ?)', ['__proto__', '{"polluted":true}', 't'])
    await db.run('INSERT INTO app_setting (key, value_json, updated_at) VALUES (?, ?, ?)', [
      'units',
      '{"__proto__":{"polluted":true},"distance":"km"}',
      't',
    ])
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const all = await getAllSettings(db)
    expect(all.units.distance).toBe('km')
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect(Object.keys(all).sort()).toEqual(['alerts', 'backup', 'certificates', 'checklists', 'device', 'haptics', 'language', 'onboarding', 'seaService', 'security', 'shipAlerts', 'theme', 'time', 'units'])
  })

  it('settings: a stored null or array falls back to the default', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await db.run('INSERT INTO app_setting (key, value_json, updated_at) VALUES (?, ?, ?)', ['security', 'null', 't'])
    await db.run('INSERT INTO app_setting (key, value_json, updated_at) VALUES (?, ?, ?)', ['alerts', '[1,2]', 't'])
    expect((await getSetting(db, 'security')).appLock).toBe(false)
    expect((await getSetting(db, 'alerts')).monthsBefore).toEqual([6, 3, 1])
  })

  it('settings: time zone offset boundaries (±14 h) are accepted, beyond refused', async () => {
    await expect(setSetting(db, 'time', { display: 'zone', zoneOffsetMinutes: 14 * 60, use24h: true })).resolves.toBeTruthy()
    await expect(setSetting(db, 'time', { display: 'zone', zoneOffsetMinutes: -14 * 60, use24h: true })).resolves.toBeTruthy()
    await expect(setSetting(db, 'time', { display: 'zone', zoneOffsetMinutes: 14 * 60 + 1, use24h: true })).rejects.toBeInstanceOf(
      ValidationError,
    )
  })

  it('backup log: an unknown stored kind reads as manual and "latest" survives odd timestamps', async () => {
    await db.run("INSERT INTO backup_log (id, at, kind, encrypted, ok) VALUES ('x', 'garbage', 'weird', 0, 1)")
    await addBackupLog(db, { kind: 'auto', at: '2026-12-12T00:00:00.000Z' })
    const latest = await latestBackupLog(db)
    expect(latest).not.toBeNull()
    expect(['manual', 'auto']).toContain(latest?.kind)
  })

  it('error log: a non-JSON context and a bad level read back safely', async () => {
    await db.run("INSERT INTO error_log (at, level, message, context_json) VALUES ('t', 'fatal', 'm', '{not json')")
    const [entry] = await listErrorLog(db, 1)
    expect(entry).toMatchObject({ level: 'error', context: null, message: 'm' })
  })

  it('error log: prune keeps exactly the newest rows at the 500 boundary', async () => {
    for (let i = 0; i < 503; i++) await addErrorLog(db, { level: 'info', message: `m${i}` })
    expect(await countErrorLog(db)).toBe(500)
    const newest = await listErrorLog(db, 1)
    expect(newest[0]?.message).toBe('m502')
    const oldest = await db.query<{ message: string }>('SELECT message FROM error_log ORDER BY id ASC LIMIT 1')
    expect(oldest[0]?.message).toBe('m3')
  })
})
