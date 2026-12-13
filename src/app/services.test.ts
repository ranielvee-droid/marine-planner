/**
 * startBackgroundServices against a real (sql.js) database with the Capacitor App listener and
 * the backup service mocked: the scheduler starts once a person exists (even if onboarding
 * creates it after boot), and auto-lock follows a security setting changed after boot.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { getAllSettings, patchSetting } from '@/data/repositories'
import { resetLockStore, useLockStore } from '@/data/security'
import { makeTestDb, seedPerson } from '@/test/utils'
import type * as SecurityModule from '@/data/security'

const runScheduler = vi.fn(async () => ({ autoBackup: 'skipped', showReminder: false }))
let appStateListener: ((state: { isActive: boolean }) => void) | null = null

vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn(async (_event: string, cb: (state: { isActive: boolean }) => void) => {
      appStateListener = cb
      return { remove: vi.fn(async () => undefined) }
    }),
  },
}))
vi.mock('@/data/backup', () => ({ createBackupService: () => ({ runScheduler }) }))
vi.mock('@/data/security', async (importOriginal) => {
  const actual = await importOriginal<typeof SecurityModule>()
  return { ...actual, hasPin: vi.fn(async () => true) }
})

const { startBackgroundServices } = await import('./boot')

const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0))
}

afterEach(() => {
  runScheduler.mockClear()
  appStateListener = null
  resetLockStore()
  vi.useRealTimers()
})

describe('startBackgroundServices', () => {
  it('runs the backup scheduler on resume once onboarding has created the person', async () => {
    const db = await makeTestDb()
    const stop = startBackgroundServices({ db, settings: await getAllSettings(db), hasPerson: false })
    await settle()
    expect(runScheduler).not.toHaveBeenCalled()
    await seedPerson(db)
    appStateListener?.({ isActive: false })
    appStateListener?.({ isActive: true })
    await settle()
    expect(runScheduler).toHaveBeenCalledOnce()
    stop()
    await db.close()
  })

  it('locks on resume after the app lock was switched on in Settings after boot', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-12T10:00:00.000Z'))
    const db = await makeTestDb()
    const stop = startBackgroundServices({ db, settings: await getAllSettings(db), hasPerson: false })
    await settle()
    await patchSetting(db, 'security', { appLock: true, autoLockMinutes: 1 })
    appStateListener?.({ isActive: false })
    vi.setSystemTime(new Date('2026-12-12T10:05:00.000Z'))
    appStateListener?.({ isActive: true })
    await settle()
    expect(useLockStore.getState().locked.app).toBe(true)
    stop()
    await db.close()
  })
})
