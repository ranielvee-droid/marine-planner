import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Database } from '@/data/db/Database'
import { getAllSettings, getFirstPerson, setSetting } from '@/data/repositories'
import { resetLockStore } from '@/data/security'
import { makeTestDb } from '@/test/utils'

import {
  type BootDeps,
  boot,
  createAppStateHandler,
  decideStartRoute,
  initialRedirect,
  isSeedRequested,
  resolveBootTheme,
  scopesToLockAtBoot,
  shouldRetryWithSqlJs,
} from './boot'
import { DEMO_PIN, isDemoLockRequested, seedDemo, seedDemoPin } from './seed'
import { resetShellStore, useShellStore } from './shellStore'

describe('boot decisions', () => {
  it('sends a first launch (no person) to onboarding, otherwise Home', () => {
    expect(decideStartRoute(false)).toBe('/onboarding')
    expect(decideStartRoute(true)).toBe('/')
  })

  it('locks nothing without a PIN, and only the scopes the settings protect with one', () => {
    expect(scopesToLockAtBoot(false, { appLock: true, meLock: true })).toEqual([])
    expect(scopesToLockAtBoot(true, { appLock: true, meLock: false })).toEqual(['app'])
    expect(scopesToLockAtBoot(true, { appLock: true, meLock: true })).toEqual(['app', 'me'])
    expect(scopesToLockAtBoot(true, { appLock: false, meLock: false })).toEqual([])
  })

  it('lets the stored theme win, but adopts an explicit mirror over an `auto` setting', () => {
    expect(resolveBootTheme('night', 'day')).toBe('night')
    expect(resolveBootTheme('auto', 'night')).toBe('night')
    expect(resolveBootTheme('auto', 'auto')).toBe('auto')
  })

  it('retries with sql.js only on the web after a jeep-sqlite attempt', () => {
    expect(shouldRetryWithSqlJs('web', 'auto')).toBe(true)
    expect(shouldRetryWithSqlJs('web', 'sqljs')).toBe(false)
    expect(shouldRetryWithSqlJs('native', 'auto')).toBe(false)
  })

  it('redirects the initial URL to onboarding except for onboarding and the dev gallery', () => {
    expect(initialRedirect('/', '/onboarding')).toBe('/onboarding')
    expect(initialRedirect('/planner', '/onboarding')).toBe('/onboarding')
    expect(initialRedirect('/onboarding/ship', '/onboarding')).toBeNull()
    expect(initialRedirect('/dev/kit', '/onboarding')).toBeNull()
    expect(initialRedirect('/planner', '/')).toBeNull()
  })

  it('treats only ?seed=demo as a seed request', () => {
    expect(isSeedRequested('?seed=demo')).toBe(true)
    expect(isSeedRequested('?x=1&seed=demo')).toBe(true)
    expect(isSeedRequested('?seed=other')).toBe(false)
    expect(isSeedRequested('')).toBe(false)
    expect(isSeedRequested('?seed=fresh')).toBe(true)
  })
})

describe('boot()', () => {
  let db: Database
  beforeEach(async () => {
    db = await makeTestDb()
    resetLockStore()
    resetShellStore()
  })
  afterEach(async () => {
    await db.close()
  })

  function deps(overrides: Partial<BootDeps> = {}): Partial<BootDeps> {
    return {
      initPlatform: async () => ({ platform: 'web', backend: 'auto' }),
      openDatabase: async () => db,
      initI18n: async () => undefined,
      applyTheme: vi.fn(),
      readMirrorTheme: () => 'auto',
      hasPin: async () => false,
      lockAll: vi.fn(),
      setErrorSink: vi.fn(),
      installGlobalErrorHandlers: vi.fn(),
      search: '',
      startServices: () => () => undefined,
      webStoreFailed: () => false,
      ...overrides,
    }
  }

  it('starts at onboarding on an empty database and at Home after the demo seed', async () => {
    expect((await boot(deps())).startRoute).toBe('/onboarding')
    const seeded = await boot(deps({ search: '?seed=demo' }))
    expect(seeded.startRoute).toBe('/')
    expect(await getFirstPerson(db)).toMatchObject({ fullName: 'Sample Officer' })
  })

  it('falls back to sql.js on the web when the first open fails, and reports a storage notice', async () => {
    const openDatabase = vi.fn(async ({ backend }: { backend: string }) => {
      if (backend === 'auto') throw new Error('jeep-sqlite failed')
      return db
    })
    const result = await boot(deps({ openDatabase }))
    expect(openDatabase).toHaveBeenCalledTimes(2)
    expect(result.backend).toBe('sqljs')
    expect(result.bootErrors.map((issue) => issue.code)).toContain('storage-fallback')
    expect(useShellStore.getState().backend).toBe('sqljs')
  })

  it('fails boot on native when the database cannot open (BootGate shows the error screen)', async () => {
    const openDatabase = vi.fn(async () => {
      throw new Error('no database')
    })
    await expect(boot(deps({ initPlatform: async () => ({ platform: 'native', backend: 'auto' }), openDatabase }))).rejects.toThrow('no database')
    expect(openDatabase).toHaveBeenCalledTimes(1)
  })

  it('applies the stored theme and locks the protected scopes when a PIN exists', async () => {
    await setSetting(db, 'theme', 'night')
    await setSetting(db, 'security', { ...(await getAllSettings(db)).security, appLock: true, meLock: true })
    const applyTheme = vi.fn()
    const lockAll = vi.fn()
    await boot(deps({ applyTheme, lockAll, hasPin: async () => true, readMirrorTheme: () => 'day' }))
    expect(applyTheme).toHaveBeenCalledWith('night')
    expect(lockAll).toHaveBeenCalledWith(['app', 'me'])
  })

  it('keeps booting when the PIN store fails, recording a security issue', async () => {
    const result = await boot(
      deps({
        hasPin: async () => {
          throw new Error('preferences unavailable')
        },
      }),
    )
    expect(result.bootErrors.map((issue) => issue.code)).toContain('security')
  })
})

describe('createAppStateHandler (auto-lock)', () => {
  const security = { appLock: true, meLock: false, autoLockMinutes: 5 }

  it('locks after the configured minutes in the background, and calls onResume', async () => {
    const times = ['2026-12-12T10:00:00.000Z', '2026-12-12T10:06:00.000Z']
    const lockAll = vi.fn()
    const onResume = vi.fn()
    const handle = createAppStateHandler({ getSecurity: () => security, hasPin: async () => true, lockAll, onResume, now: () => times.shift() ?? '' })
    await handle(false)
    await handle(true)
    expect(onResume).toHaveBeenCalledOnce()
    expect(lockAll).toHaveBeenCalledWith(['app'])
  })

  it('does not lock on a short absence or without a PIN', async () => {
    const lockAll = vi.fn()
    const short = ['2026-12-12T10:00:00.000Z', '2026-12-12T10:01:00.000Z']
    const handle = createAppStateHandler({ getSecurity: () => security, hasPin: async () => true, lockAll, now: () => short.shift() ?? '' })
    await handle(false)
    await handle(true)
    const long = ['2026-12-12T10:00:00.000Z', '2026-12-12T11:00:00.000Z']
    const noPin = createAppStateHandler({ getSecurity: () => security, hasPin: async () => false, lockAll, now: () => long.shift() ?? '' })
    await noPin(false)
    await noPin(true)
    expect(lockAll).not.toHaveBeenCalled()
  })
})

describe('seedDemo', () => {
  it('creates the fictional person, ship, current contract and 4-8 watch once', async () => {
    const db = await makeTestDb()
    expect(await seedDemo(db)).toEqual({ seeded: true })
    expect(await seedDemo(db)).toEqual({ seeded: false })
    const [{ c: persons }] = (await db.query<{ c: number }>('SELECT COUNT(*) AS c FROM person')) as [{ c: number }]
    const ships = await db.query<{ name: string; imo: string }>('SELECT name, imo FROM ship')
    const watches = await db.query<{ pattern: string }>('SELECT pattern FROM watch_schedule')
    expect(persons).toBe(1)
    expect(ships).toEqual([{ name: 'MV Example Carrier', imo: '9074729' }])
    expect(watches).toEqual([{ pattern: '4-8' }])
    expect((await getAllSettings(db)).onboarding.completedAt).toBeTruthy()
    await db.close()
  })
})

describe('demo PIN for lock screenshots', () => {
  it('is requested only with the demo seed and a ?lock= scope', () => {
    expect(isDemoLockRequested('?seed=demo&lock=app')).toBe(true)
    expect(isDemoLockRequested('?lock=app')).toBe(false)
    expect(isDemoLockRequested('?seed=demo')).toBe(false)
    expect(isDemoLockRequested('?seed=demo&lock=')).toBe(false)
  })

  it('sets the demo PIN only when no PIN exists', async () => {
    const setPin = vi.fn(async () => undefined)
    expect(await seedDemoPin({ hasPin: async () => false, setPin })).toBe(true)
    expect(setPin).toHaveBeenCalledWith(DEMO_PIN)
    setPin.mockClear()
    expect(await seedDemoPin({ hasPin: async () => true, setPin })).toBe(false)
    expect(setPin).not.toHaveBeenCalled()
  })
})
