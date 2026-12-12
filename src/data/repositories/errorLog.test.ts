import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { makeTestDb } from '@/test/utils'
import { ERROR_LOG_MAX, addErrorLog, clearErrorLog, countErrorLog, listErrorLog, pruneErrorLog } from './errorLog'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

describe('errorLogRepo', () => {
  it('adds entries with context JSON and lists newest first', async () => {
    const first = await addErrorLog(db, { level: 'error', message: 'boom', source: 'test', stack: 'at x', context: { route: '/me', n: 1 } })
    const second = await addErrorLog(db, { level: 'warn', message: 'careful' })
    expect(first.id).toBe(1)
    expect(second.id).toBe(2)
    const entries = await listErrorLog(db)
    expect(entries.map((e) => e.message)).toEqual(['careful', 'boom'])
    expect(entries[1]).toMatchObject({ level: 'error', source: 'test', stack: 'at x', context: { route: '/me', n: 1 } })
    expect(entries[0]).toMatchObject({ level: 'warn', source: null, stack: null, context: null })
    expect(entries[0]?.at).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })

  it('normalises odd input: unknown level, empty message, huge text', async () => {
    const entry = await addErrorLog(db, { level: 'fatal' as never, message: '   ', stack: 'x'.repeat(20_000) })
    expect(entry.level).toBe('error')
    expect(entry.message).toBe('(no message)')
    expect(entry.stack?.length).toBeLessThanOrEqual(16_000)
    const [stored] = await listErrorLog(db, 1)
    expect(stored?.level).toBe('error')
  })

  it('prunes to the newest N rows', async () => {
    for (let i = 1; i <= 8; i++) await addErrorLog(db, { level: 'info', message: `m${i}` }, { keep: 5 })
    expect(await countErrorLog(db)).toBe(5)
    expect((await listErrorLog(db)).map((e) => e.message)).toEqual(['m8', 'm7', 'm6', 'm5', 'm4'])
    expect(await pruneErrorLog(db, 2)).toBe(3)
    expect((await listErrorLog(db)).map((e) => e.message)).toEqual(['m8', 'm7'])
  })

  it('keeps at most 500 rows by default', async () => {
    await db.transaction(async (tx) => {
      for (let i = 0; i < 505; i++) await tx.run("INSERT INTO error_log (at, level, message) VALUES ('t', 'info', ?)", [`bulk ${i}`])
    })
    await addErrorLog(db, { level: 'error', message: 'latest' })
    expect(await countErrorLog(db)).toBe(ERROR_LOG_MAX)
    const entries = await listErrorLog(db, 1000)
    expect(entries[0]?.message).toBe('latest')
    expect(entries.at(-1)?.message).toBe('bulk 6')
  })

  it('clears everything and clamps list limits', async () => {
    await addErrorLog(db, { level: 'info', message: 'a' })
    await addErrorLog(db, { level: 'info', message: 'b' })
    expect(await listErrorLog(db, 0)).toHaveLength(1)
    expect(await listErrorLog(db, Number.NaN)).toHaveLength(2)
    expect(await clearErrorLog(db)).toBe(2)
    expect(await countErrorLog(db)).toBe(0)
  })
})
