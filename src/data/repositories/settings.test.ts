import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { resetErrorReporting } from '@/data/platform/errorReporting'
import { ValidationError } from '@/domain/errors'
import { SETTINGS } from '@/domain/settings'
import { makeTestDb } from '@/test/utils'
import { ensureDeviceSetting, getAllSettings, getSetting, patchSetting, resetSetting, setManySettings, setSetting, settingsRepo } from './settings'

let db: SqlJsDatabase

beforeEach(async () => {
  resetErrorReporting()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

describe('settingsRepo', () => {
  it('returns defaults for every key on an empty database', async () => {
    const all = await getAllSettings(db)
    expect(all).toEqual(SETTINGS)
    expect(await getSetting(db, 'language')).toBe(SETTINGS.language)
  })

  it('stores and reads back typed values', async () => {
    expect(await setSetting(db, 'language', 'fil')).toBe('fil')
    await setSetting(db, 'alerts', { monthsBefore: [12, 1], onDay: false })
    expect(await getSetting(db, 'language')).toBe('fil')
    expect(await getSetting(db, 'alerts')).toEqual({ monthsBefore: [12, 1], onDay: false })
    const all = await getAllSettings(db)
    expect(all.language).toBe('fil')
    expect(all.units).toEqual(SETTINGS.units)
    expect(await db.query('SELECT key FROM app_setting ORDER BY key')).toEqual([{ key: 'alerts' }, { key: 'language' }])
  })

  it('rejects invalid writes and leaves the stored value untouched', async () => {
    await setSetting(db, 'language', 'fil')
    await expect(setSetting(db, 'language', 'de' as never)).rejects.toBeInstanceOf(ValidationError)
    expect(await getSetting(db, 'language')).toBe('fil')
    await expect(setSetting(db, 'security', { appLock: 'yes' } as never)).rejects.toBeInstanceOf(ValidationError)
  })

  it('repairs corrupted stored data on read', async () => {
    await db.run("INSERT INTO app_setting (key, value_json, updated_at) VALUES ('language', '{{{', 't')")
    await db.run("INSERT INTO app_setting (key, value_json, updated_at) VALUES ('backup', ?, 't')", [JSON.stringify({ autoDaily: false, keep: 'many' })])
    await db.run("INSERT INTO app_setting (key, value_json, updated_at) VALUES ('unknown_key', '1', 't')")
    // A theme stored before the app had one light look is ignored, not an error.
    await db.run("INSERT INTO app_setting (key, value_json, updated_at) VALUES ('theme', '\"night\"', 't')")
    const all = await getAllSettings(db)
    expect(all.language).toBe(SETTINGS.language)
    expect(all.backup).toEqual({ autoDaily: false, keep: 7, reminderDays: 7 })
    expect('unknown_key' in all).toBe(false)
    expect('theme' in all).toBe(false)
  })

  it('setMany is atomic: an invalid value stops every write', async () => {
    await expect(setManySettings(db, { haptics: false, language: 'xx' as never })).rejects.toBeInstanceOf(ValidationError)
    expect(await db.query('SELECT COUNT(*) AS c FROM app_setting')).toEqual([{ c: 0 }])
    await setManySettings(db, { haptics: false, language: 'fil', bogus: 1 } as never)
    expect(await getSetting(db, 'haptics')).toBe(false)
    expect(await getSetting(db, 'language')).toBe('fil')
    expect(await db.query('SELECT COUNT(*) AS c FROM app_setting')).toEqual([{ c: 2 }])
  })

  it('patchSetting merges into object settings and can drop optional fields', async () => {
    const stamped = await patchSetting(db, 'backup', { lastAutoAt: '2026-12-12T10:00:00.000Z' })
    expect(stamped).toEqual({ autoDaily: true, keep: 7, reminderDays: 7, lastAutoAt: '2026-12-12T10:00:00.000Z' })
    const cleared = await patchSetting(db, 'backup', { lastAutoAt: undefined, keep: 3 })
    expect(cleared).toEqual({ autoDaily: true, keep: 3, reminderDays: 7 })
    await expect(patchSetting(db, 'backup', { keep: 99 })).rejects.toBeInstanceOf(ValidationError)
    expect(await settingsRepo.get(db, 'backup')).toEqual(cleared)
  })

  it('resetSetting removes the row so the default applies again', async () => {
    await setSetting(db, 'language', 'fil')
    expect(await resetSetting(db, 'language')).toBe(SETTINGS.language)
    expect(await getSetting(db, 'language')).toBe(SETTINGS.language)
  })

  it('ensureDeviceSetting assigns a stable id once', async () => {
    const first = await ensureDeviceSetting(db, { name: 'Bridge tablet' })
    expect(first.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(first).toMatchObject({ name: 'Bridge tablet', role: 'main' })
    const second = await ensureDeviceSetting(db, { name: 'Other' })
    expect(second).toEqual(first)
  })
})
