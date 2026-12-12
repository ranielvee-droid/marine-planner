import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { listErrorLog } from '@/data/repositories/errorLog'
import { makeTestDb } from '@/test/utils'
import {
  flushErrorReports,
  installGlobalErrorHandlers,
  normalizeError,
  queuedReportCount,
  reportError,
  reportInfo,
  reportWarning,
  resetErrorReporting,
  setErrorSink,
} from './errorReporting'

let db: SqlJsDatabase

beforeEach(async () => {
  resetErrorReporting()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'info').mockImplementation(() => {})
  db = await makeTestDb()
})
afterEach(async () => {
  resetErrorReporting()
  await db.close()
})

describe('normalizeError', () => {
  it('handles Error, string, object and primitives', () => {
    const err = new TypeError('bad type')
    expect(normalizeError(err)).toMatchObject({ name: 'TypeError', message: 'bad type' })
    expect(normalizeError(err).stack).toBeTypeOf('string')
    expect(normalizeError('plain')).toEqual({ name: 'Error', message: 'plain', stack: null })
    expect(normalizeError({ message: 'from plugin', name: 'PluginError' })).toMatchObject({ name: 'PluginError', message: 'from plugin' })
    expect(normalizeError({ code: 7 }).message).toBe('{"code":7}')
    expect(normalizeError(undefined).message).toBe('undefined')
    expect(normalizeError(42).message).toBe('42')
  })
})

describe('reportError', () => {
  it('queues reports until a sink exists, then writes them all', async () => {
    reportError(new Error('early one'), { source: 'boot' })
    reportWarning('early two')
    expect(queuedReportCount()).toBe(2)
    setErrorSink(db)
    await flushErrorReports()
    expect(queuedReportCount()).toBe(0)
    const entries = await listErrorLog(db)
    expect(entries.map((e) => [e.level, e.message, e.source])).toEqual([
      ['warn', 'early two', null],
      ['error', 'early one', 'boot'],
    ])
    expect(entries[1]?.stack).toContain('early one')
    expect(entries[1]?.context).toMatchObject({ name: 'Error' })
  })

  it('writes directly once connected, with level and extra context', async () => {
    setErrorSink(db)
    reportError('soft failure', { level: 'warn', source: 'backup.export', fileName: 'x.seabak' })
    reportInfo('note', { source: 'scheduler' })
    await flushErrorReports()
    const entries = await listErrorLog(db)
    expect(entries).toHaveLength(2)
    expect(entries[1]).toMatchObject({ level: 'warn', source: 'backup.export', context: { name: 'Error', fileName: 'x.seabak' } })
    expect(entries[0]).toMatchObject({ level: 'info', message: 'note' })
    expect(console.warn).toHaveBeenCalled()
    expect(console.info).toHaveBeenCalled()
  })

  it('suppresses identical bursts within one second', async () => {
    setErrorSink(db)
    for (let i = 0; i < 20; i++) reportError(new Error('render loop'), { source: 'ui' })
    reportError(new Error('different'), { source: 'ui' })
    await flushErrorReports()
    expect((await listErrorLog(db)).map((e) => e.message)).toEqual(['different', 'render loop'])
  })

  it('never throws when the sink fails and keeps going', async () => {
    setErrorSink(db)
    await db.close()
    expect(() => reportError(new Error('after close'))).not.toThrow()
    await expect(flushErrorReports()).resolves.toBeUndefined()
    expect(console.error).toHaveBeenCalledWith('[errorReporting] could not write to error_log', expect.anything())
    db = await makeTestDb()
  })

  it('caps the queue while there is no sink', () => {
    for (let i = 0; i < 150; i++) reportError(new Error(`e${i}`))
    expect(queuedReportCount()).toBe(100)
  })
})

describe('installGlobalErrorHandlers', () => {
  it('listens for error and unhandledrejection events and can be uninstalled', async () => {
    const target = new EventTarget()
    const uninstall = installGlobalErrorHandlers(target as unknown as Window)
    expect(installGlobalErrorHandlers(target as unknown as Window)).toBe(uninstall) // idempotent
    setErrorSink(db)
    const errorEvent = new Event('error') as Event & { error?: unknown; message?: string }
    errorEvent.error = new Error('uncaught thing')
    target.dispatchEvent(errorEvent)
    const rejection = new Event('unhandledrejection') as Event & { reason?: unknown }
    rejection.reason = 'promise said no'
    target.dispatchEvent(rejection)
    await flushErrorReports()
    const entries = await listErrorLog(db)
    expect(entries.map((e) => [e.source, e.message])).toEqual([
      ['unhandledrejection', 'promise said no'],
      ['window.onerror', 'uncaught thing'],
    ])
    uninstall()
    target.dispatchEvent(rejection)
    await flushErrorReports()
    expect(await listErrorLog(db)).toHaveLength(2)
  })
})
