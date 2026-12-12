import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { listErrorLog } from '@/data/repositories/errorLog'
import { makeTestDb } from '@/test/utils'
import { REDACTED, flushErrorReports, normalizeError, redactSensitive, reportError, resetErrorReporting, setErrorSink } from './errorReporting'

let db: SqlJsDatabase
let consoleError: ReturnType<typeof vi.spyOn>

beforeEach(async () => {
  resetErrorReporting()
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  db = await makeTestDb()
})
afterEach(async () => {
  resetErrorReporting()
  vi.restoreAllMocks()
  await db.close()
})

describe('errorReporting privacy', () => {
  it('never stores or prints secret-looking context values', async () => {
    setErrorSink(db)
    reportError(new Error('unlock failed'), {
      source: 'lock',
      pin: '1234',
      password: 'hunter2',
      nested: { encryptionSecret: 's3cr3t', salt: 'abc', keep: 'visible' },
      list: [{ token: 't0k3n' }],
      key: 'theme', // a settings key name, not a secret
    })
    await flushErrorReports()
    const [entry] = await listErrorLog(db, 1)
    const stored = JSON.stringify(entry)
    for (const secret of ['1234', 'hunter2', 's3cr3t', 't0k3n', '"abc"']) expect(stored).not.toContain(secret)
    expect(entry?.context).toMatchObject({ pin: REDACTED, password: REDACTED, nested: { keep: 'visible' }, key: 'theme' })
    const printed = consoleError.mock.calls.flat().map(String).join(' ')
    expect(printed).not.toContain('hunter2')
  })

  it('redacts secrets inside a rejected plain object', () => {
    const n = normalizeError({ password: 'hunter2', code: 7 })
    expect(n.message).not.toContain('hunter2')
    expect(n.message).toContain('7')
  })

  it('redactSensitive leaves ordinary data and binary values alone and stops at depth', () => {
    const bytes = new Uint8Array([1])
    expect(redactSensitive({ shipName: 'x', count: 2, bytes })).toEqual({ shipName: 'x', count: 2, bytes })
    expect(redactSensitive('pin')).toBe('pin')
    expect(redactSensitive({ passagePlan: 'keep', bypassed: 1 })).toEqual({ passagePlan: 'keep', bypassed: 1 })
    const deep: Record<string, unknown> = {}
    let cur = deep
    for (let i = 0; i < 20; i++) {
      const next: Record<string, unknown> = {}
      cur.child = next
      cur = next
    }
    expect(() => redactSensitive(deep)).not.toThrow()
  })
})

describe('errorReporting robustness', () => {
  it('survives circular context, huge messages and a closed sink', async () => {
    setErrorSink(db)
    const circular: Record<string, unknown> = { name: 'loop' }
    circular.self = circular
    reportError('x'.repeat(50_000), { source: 'test', circular })
    await flushErrorReports()
    const [entry] = await listErrorLog(db, 1)
    expect(entry?.message.length).toBeLessThanOrEqual(4000)
    await db.close()
    expect(() => reportError(new Error('after close'))).not.toThrow()
    await expect(flushErrorReports()).resolves.toBeUndefined()
    db = await makeTestDb()
  })

  it('a report made inside a transaction waits for it instead of deadlocking or being rolled back', async () => {
    setErrorSink(db)
    await expect(
      db.transaction(async (tx) => {
        await tx.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p', '', '', 't', 't')")
        reportError(new Error('inside'), { source: 'tx' })
        throw new Error('roll back')
      }),
    ).rejects.toThrow('roll back')
    await flushErrorReports()
    expect((await listErrorLog(db, 5)).map((e) => e.message)).toEqual(['inside'])
    expect(await db.query('SELECT COUNT(*) AS n FROM person')).toEqual([{ n: 0 }])
  })
})
