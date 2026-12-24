import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { listErrorLog } from '@/data/repositories/errorLog'
import { makeTestDb } from '@/test/utils'
import {
  MASK_PREFIX,
  REDACTED,
  flushErrorReports,
  maskSensitiveText,
  normalizeError,
  redactSensitive,
  reportError,
  resetErrorReporting,
  setErrorSink,
} from './errorReporting'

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
      key: 'language', // a settings key name, not a secret
    })
    await flushErrorReports()
    const [entry] = await listErrorLog(db, 1)
    const stored = JSON.stringify(entry)
    for (const secret of ['1234', 'hunter2', 's3cr3t', 't0k3n', '"abc"']) expect(stored).not.toContain(secret)
    expect(entry?.context).toMatchObject({ pin: REDACTED, password: REDACTED, nested: { keep: 'visible' }, key: 'language' })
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

describe('errorReporting: Me register fields and value masking', () => {
  it('redacts the personal keys of the Me register at any depth', () => {
    const out = redactSensitive({
      accountNumber: '000123456789',
      account_number: 'x',
      accountName: 'Sample Officer',
      number: 'P0000000A',
      swift: 'EXMPPHM1',
      iban: 'XX00',
      passportNumber: 'P0000000A',
      document: 'd',
      documentNumber: 'D1',
      crewId: 'CREW-000000',
      crew_id: 'c',
      dateOfBirth: '1998-03-14',
      date_of_birth: 'x',
      mobile: '+00 000',
      phone: '0',
      email: 'sample.officer@example.com',
      address: 'Sample City',
      nested: [{ passport: 'P0000000A' }],
    }) as Record<string, unknown>
    for (const [k, v] of Object.entries(out)) {
      if (k === 'nested') continue
      expect(v, k).toBe(REDACTED)
    }
    expect(out.nested).toEqual([{ passport: REDACTED }])
    // Ordinary keys that merely contain these words stay readable.
    expect(redactSensitive({ count: 3, line: 12, documentId: 'abc', source: 'x' })).toEqual({ count: 3, line: 12, documentId: 'abc', source: 'x' })
  })

  it('masks identifier-looking tokens in text: 6+ characters with 4+ digits keep only the last 4', () => {
    expect(maskSensitiveText('Could not save passport P1234567A')).toBe(`Could not save passport ${MASK_PREFIX}567A`)
    expect(maskSensitiveText('account 0001-2345-6789 and 0001 2345 6789')).toBe(`account ${MASK_PREFIX}6789 and ${MASK_PREFIX}6789`)
    expect(maskSensitiveText('crew CREW-000123')).toBe(`crew ${MASK_PREFIX}0123`)
    // Short numbers, words, codes with few digits and ISO dates stay.
    expect(maskSensitiveText('expires 2026-12-13 in 30 days, code AB12CD, row 12345')).toBe('expires 2026-12-13 in 30 days, code AB12CD, row 12345')
    expect(maskSensitiveText('')).toBe('')
  })

  it('stores neither the message nor the context in clear (reviewer evidence R2-02)', async () => {
    setErrorSink(db)
    const err = new Error('Could not save passport P1234567A')
    reportError(err, {
      source: 'me.bank',
      accountNumber: '000123456789',
      number: 'P1234567A',
      swift: 'EXMPPHM1',
      passportNumber: 'P1234567A',
      detail: 'saving 000123456789 failed',
    })
    await flushErrorReports()
    const [entry] = await listErrorLog(db, 1)
    const stored = JSON.stringify(entry)
    for (const secret of ['P1234567A', '000123456789', 'EXMPPHM1']) expect(stored).not.toContain(secret)
    expect(entry?.message).toBe(`Could not save passport ${MASK_PREFIX}567A`)
    expect(entry?.context).toMatchObject({ accountNumber: REDACTED, number: REDACTED, swift: REDACTED, passportNumber: REDACTED, detail: `saving ${MASK_PREFIX}6789 failed` })
    const printed = consoleError.mock.calls.flat().map(String).join(' ')
    expect(printed).not.toContain('P1234567A')
  })

  it('masks the stack, string throws and non-Error objects before serialising them', () => {
    const err = new Error('bad P1234567A')
    err.stack = 'Error: bad P1234567A\n    at save (app.js:1:2)'
    const n = normalizeError(err)
    expect(n.message).not.toContain('P1234567A')
    expect(n.stack).not.toContain('P1234567A')
    expect(n.stack).toContain('app.js:1:2')
    expect(normalizeError('number 000123456789 rejected').message).toBe(`number ${MASK_PREFIX}6789 rejected`)
    expect(normalizeError({ message: 'plugin: P1234567A', stack: 'x P1234567A' })).toMatchObject({ message: `plugin: ${MASK_PREFIX}567A`, stack: `x ${MASK_PREFIX}567A` })
    const plain = normalizeError({ code: 7, accountNumber: '000123456789', hint: 'P1234567A' })
    expect(plain.message).not.toContain('000123456789')
    expect(plain.message).not.toContain('P1234567A')
    expect(plain.message).toContain('"code":7')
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
