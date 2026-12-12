import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { ValidationError } from '@/domain/errors'
import { makeTestDb } from '@/test/utils'
import { addBackupLog, clearBackupLog, latestBackupLog, listBackupLog, pruneBackupLog } from './backupLog'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

describe('backupLogRepo', () => {
  it('records attempts and reads them back newest first', async () => {
    await addBackupLog(db, { kind: 'auto', at: '2026-12-10T00:00:00.000Z', fileName: 'a.seabak', sizeBytes: 100 })
    await addBackupLog(db, { kind: 'manual', at: '2026-12-11T00:00:00.000Z', fileName: 'b.seabak', sizeBytes: 200, encrypted: true })
    await addBackupLog(db, { kind: 'auto', at: '2026-12-12T00:00:00.000Z', ok: false, message: 'no space' })
    const all = await listBackupLog(db)
    expect(all.map((e) => e.fileName)).toEqual([null, 'b.seabak', 'a.seabak'])
    expect(all[1]).toMatchObject({ kind: 'manual', encrypted: true, ok: true, sizeBytes: 200 })
    expect(all[0]).toMatchObject({ kind: 'auto', ok: false, message: 'no space', encrypted: false })
    expect((await listBackupLog(db, 10, 'manual')).map((e) => e.kind)).toEqual(['manual'])
  })

  it('finds the latest entry per kind, optionally only successful ones', async () => {
    await addBackupLog(db, { kind: 'auto', at: '2026-12-10T00:00:00.000Z', fileName: 'ok.seabak' })
    await addBackupLog(db, { kind: 'auto', at: '2026-12-12T00:00:00.000Z', ok: false })
    await addBackupLog(db, { kind: 'restore', at: '2026-12-11T00:00:00.000Z' })
    expect((await latestBackupLog(db))?.kind).toBe('auto')
    expect((await latestBackupLog(db, 'auto'))?.ok).toBe(false)
    expect((await latestBackupLog(db, 'auto', { okOnly: true }))?.fileName).toBe('ok.seabak')
    expect((await latestBackupLog(db, 'restore'))?.at).toBe('2026-12-11T00:00:00.000Z')
    expect(await latestBackupLog(db, 'pre-restore')).toBeNull()
  })

  it('validates kind and size', async () => {
    await expect(addBackupLog(db, { kind: 'cloud' as never })).rejects.toBeInstanceOf(ValidationError)
    await expect(addBackupLog(db, { kind: 'manual', sizeBytes: -5 })).rejects.toBeInstanceOf(ValidationError)
  })

  it('prunes and clears', async () => {
    for (let i = 0; i < 5; i++) await addBackupLog(db, { kind: 'auto', at: `2026-12-0${i + 1}T00:00:00.000Z`, fileName: `${i}` })
    expect(await pruneBackupLog(db, 2)).toBe(3)
    expect((await listBackupLog(db)).map((e) => e.fileName)).toEqual(['4', '3'])
    expect(await clearBackupLog(db)).toBe(2)
    expect(await listBackupLog(db)).toEqual([])
  })
})
