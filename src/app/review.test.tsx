/**
 * Adversarial tests from the shell review: auto-lock with settings changed after boot, scheduler after
 * onboarding, Back under the lock, initial URL in hash mode, toast offsets, i18n completeness, crash
 * heading level. (Contrast and the one light look: src/design/__tests__/tokens.test.ts.)
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { getAllSettings, patchSetting } from '@/data/repositories'
import { resetLockStore } from '@/data/security'
import { initI18n } from '@/i18n'
import { makeTestDb, renderWithProviders } from '@/test/utils'

import { createAppStateHandler } from './boot'
import { RouteErrorScreen } from './ErrorBoundary'
import { prepareInitialUrl } from './initialUrl'
import { decideBack } from './shell/backLogic'
import { TOAST_OFFSET_ABOVE_FAB, TOAST_OFFSET_ABOVE_NAV, TOAST_OFFSET_DEFAULT, toastOffsetFor } from './shell/toastOffset'
import { isKeyboardOpen, opensSoftKeyboard } from './shell/useSoftKeyboardOpen'

const ROOT = resolve(__dirname, '../..')
const read = (path: string): string => readFileSync(resolve(ROOT, path), 'utf8')

afterEach(() => {
  cleanup()
  resetLockStore()
})

// ---------------------------------------------------------------------------------------------
// Auto-lock reads the security setting at resume time
// ---------------------------------------------------------------------------------------------

describe('auto-lock after a settings change made while running', () => {
  it('locks on resume when Settings turned the app lock on after boot', async () => {
    const db = await makeTestDb()
    const lockAll = vi.fn()
    let t = Date.parse('2026-12-12T10:00:00.000Z')
    const handler = createAppStateHandler({
      // Fresh read each time, as startBackgroundServices does.
      getSecurity: async () => (await getAllSettings(db)).security,
      hasPin: async () => true,
      lockAll,
      now: () => new Date(t).toISOString(),
    })
    // Boot-time setting: no lock. The user turns it on afterwards.
    await patchSetting(db, 'security', { appLock: true, autoLockMinutes: 1 })
    await handler(false)
    t += 2 * 60_000
    await handler(true)
    expect(lockAll).toHaveBeenCalledWith(expect.arrayContaining(['app']))
    await db.close()
  })

  it('does not lock (and does not throw) when the settings read fails', async () => {
    const lockAll = vi.fn()
    const handler = createAppStateHandler({
      getSecurity: () => Promise.reject(new Error('db closed')),
      hasPin: async () => true,
      lockAll,
    })
    await handler(false)
    await expect(handler(true)).resolves.toBeUndefined()
    expect(lockAll).not.toHaveBeenCalled()
  })
})

// ---------------------------------------------------------------------------------------------
// Back under the app lock; toast offsets; soft keyboard
// ---------------------------------------------------------------------------------------------

describe('Back while the app is locked', () => {
  it('leaves the app instead of navigating underneath the lock screen (even over a dialog)', () => {
    const closeTopOverlay = vi.fn(() => true)
    expect(decideBack({ pathname: '/settings/security', historyIndex: 3, closeTopOverlay, appLocked: true })).toEqual({ type: 'minimize' })
    expect(closeTopOverlay).not.toHaveBeenCalled()
  })
})

describe('toast offset', () => {
  it('clears the bottom bar on phones, the FAB when shown, and is 16 elsewhere', () => {
    expect(toastOffsetFor(true, false)).toBe(TOAST_OFFSET_ABOVE_NAV)
    expect(toastOffsetFor(true, true)).toBe(TOAST_OFFSET_ABOVE_FAB)
    // Tablets, and phone sub-screens (no bottom bar there).
    expect(toastOffsetFor(false, true)).toBe(TOAST_OFFSET_DEFAULT)
    expect(toastOffsetFor(false, false)).toBe(TOAST_OFFSET_DEFAULT)
  })
})

describe('soft keyboard detection', () => {
  it('counts text fields only, never the in-app pad, buttons or read-only fields', () => {
    const make = (html: string): Element => {
      const host = document.createElement('div')
      host.innerHTML = html
      return host.firstElementChild as Element
    }
    expect(opensSoftKeyboard(make('<input type="text">'))).toBe(true)
    expect(opensSoftKeyboard(make('<textarea></textarea>'))).toBe(true)
    expect(opensSoftKeyboard(make('<input inputmode="none">'))).toBe(false)
    expect(opensSoftKeyboard(make('<input type="checkbox">'))).toBe(false)
    expect(opensSoftKeyboard(make('<input readonly>'))).toBe(false)
    expect(opensSoftKeyboard(make('<button>x</button>'))).toBe(false)
    expect(opensSoftKeyboard(null)).toBe(false)
  })

  it('needs both a focused field and a shrunken window', () => {
    expect(isKeyboardOpen(true, 915, 500)).toBe(true)
    expect(isKeyboardOpen(true, 915, 900)).toBe(false)
    expect(isKeyboardOpen(false, 915, 500)).toBe(false)
  })
})

// ---------------------------------------------------------------------------------------------
// Initial URL (boot redirect + seed strip), browser and hash routing
// ---------------------------------------------------------------------------------------------

describe('prepareInitialUrl', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('redirects a first launch to onboarding and strips ?seed=demo, keeping other params', () => {
    window.history.replaceState(null, '', '/planner?seed=demo&x=1#top')
    prepareInitialUrl({ startRoute: '/onboarding' }, false)
    expect(`${location.pathname}${location.search}${location.hash}`).toBe('/onboarding?x=1#top')
  })

  it('keeps the URL when a person exists', () => {
    window.history.replaceState(null, '', '/navigation')
    prepareInitialUrl({ startRoute: '/' }, false)
    expect(location.pathname).toBe('/navigation')
  })

  it('in hash routing redirects inside the hash and never rewrites the document path', () => {
    window.history.replaceState(null, '', '/index.html#/planner')
    prepareInitialUrl({ startRoute: '/onboarding' }, true)
    expect(location.pathname).toBe('/index.html')
    expect(location.hash).toBe('#/onboarding')
    window.history.replaceState(null, '', '/index.html#/onboarding/step')
    prepareInitialUrl({ startRoute: '/onboarding' }, true)
    expect(location.hash).toBe('#/onboarding/step')
  })
})

// ---------------------------------------------------------------------------------------------
// i18n: the shell's keys exist; fil has nothing en lacks
// ---------------------------------------------------------------------------------------------

function flatKeys(obj: unknown, prefix = ''): string[] {
  if (!obj || typeof obj !== 'object') return [prefix]
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) => flatKeys(v, prefix ? `${prefix}.${k}` : k))
}

describe('i18n completeness', () => {
  it('fil/shell.json has no key that en/shell.json lacks', () => {
    const en = new Set(flatKeys(JSON.parse(read('src/i18n/locales/en/shell.json'))))
    const fil = flatKeys(JSON.parse(read('src/i18n/locales/fil/shell.json')))
    expect(fil.filter((k) => !en.has(k))).toEqual([])
  })

  it("every 'shell:…' key used in src/app and the placeholder routes exists in en", () => {
    const en = new Set(flatKeys(JSON.parse(read('src/i18n/locales/en/shell.json'))))
    const files = [
      'src/app/App.tsx',
      'src/app/BootGate.tsx',
      'src/app/ErrorBoundary.tsx',
      'src/app/boot.ts',
      'src/app/providers/SettingsProvider.tsx',
      'src/app/router.tsx',
      'src/app/shell/AppShell.tsx',
      'src/app/shell/BottomNav.tsx',
      'src/app/shell/Sidebar.tsx',
      'src/app/shell/TopBar.tsx',
      'src/app/shell/OfflineBadge.tsx',
      'src/app/shell/QuickAddButton.tsx',
      'src/app/shell/RouteFallback.tsx',
      'src/app/shell/NotFound.tsx',
      'src/features/lock/LockScreen.tsx',
      'src/features/home/routes.tsx',
      'src/features/ship/routes.tsx',
      'src/features/me/routes.tsx',
      'src/features/onboarding/routes.tsx',
      'src/features/backup/routes.tsx',
      'src/features/settings/routes.tsx',
    ]
    const used = files.flatMap((f) => [...read(f).matchAll(/['"`]shell:([\w.]+)['"`]/g)].map((m) => m[1] ?? ''))
    expect(used.length).toBeGreaterThan(20)
    expect(used.filter((k) => !en.has(k))).toEqual([])
  })

  it('the Planner and Navigation landings render no missing keys', async () => {
    const { default: PlannerScreen } = await import('@/features/planner/PlannerScreen')
    const { default: NavigationScreen } = await import('@/features/navigation/NavigationScreen')
    for (const Screen of [PlannerScreen, NavigationScreen]) {
      const { db, container, unmount } = await renderWithProviders(<Screen />)
      // The Planner reads the database first (a skeleton until then); its no-profile state then shows.
      if (Screen === PlannerScreen) await screen.findByTestId('planner-no-person')
      const text = container.textContent ?? ''
      expect(text.length).toBeGreaterThan(50)
      expect(text).not.toMatch(/\b(upcoming|tools|empty)\.[a-zA-Z]+/)
      unmount()
      await db.close()
    }
  })
})

// ---------------------------------------------------------------------------------------------
// Route errors keep one h1 per page
// ---------------------------------------------------------------------------------------------

function Boom(): never {
  throw new Error('boom')
}

describe('route error screen', () => {
  it('uses an h2 inside the shell (the app bar owns the h1) and an h1 outside it', async () => {
    await initI18n('en')
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const inside = createMemoryRouter([{ id: 'shell', path: '/', errorElement: <RouteErrorScreen />, children: [{ index: true, element: <Boom /> }] }])
    // The error element sits on the 'shell' route itself here; matches still include it.
    const a = render(<RouterProvider router={inside} />)
    expect(await screen.findByRole('heading', { level: 2 })).toBeInTheDocument()
    a.unmount()
    const outside = createMemoryRouter([{ id: 'other', path: '/', errorElement: <RouteErrorScreen />, element: <Boom /> }])
    render(<RouterProvider router={outside} />)
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
    spy.mockRestore()
  })
})

// ---------------------------------------------------------------------------------------------
// Inventory after the scope change of 14 Dec 2026: the Phase 3 ship features are gone
// ---------------------------------------------------------------------------------------------

describe('inventory: no Phase 3 ship features', () => {
  function paths(routes: readonly { path?: string; children?: unknown }[]): string[] {
    return routes.flatMap((r) => [...(r.path ? [r.path] : []), ...(Array.isArray(r.children) ? paths(r.children as { path?: string }[]) : [])])
  }

  it('the Ship tab has only the ship screen and a ship by id', async () => {
    const { buildRoutes } = await import('./router')
    const ship = paths(buildRoutes()).filter((p) => p === '/ship' || p.startsWith('/ship/'))
    expect(ship.sort()).toEqual(['/ship', '/ship/:shipId'])
  })

  it('has no ship register namespaces, tables, settings or screenshot routes', async () => {
    const { existsSync } = await import('node:fs')
    for (const ns of ['shipregister', 'ship-equipment', 'ship-checks']) expect(existsSync(resolve(ROOT, `src/i18n/locales/en/${ns}.json`))).toBe(false)
    const { TABLES } = await import('@/data/db/tables')
    const { TABLES_DROPPED_IN_V4 } = await import('@/data/db/migrations')
    for (const table of TABLES_DROPPED_IN_V4) expect(TABLES).not.toContain(table)
    const { SETTING_KEYS } = await import('@/domain/settings')
    expect(SETTING_KEYS).not.toContain('shipAlerts')
    expect(SETTING_KEYS).not.toContain('checklists')
    const screens = JSON.parse(read('scripts/screenshot-routes.json')) as { routes: { name: string; path: string }[] }
    expect(screens.routes.filter((r) => r.path.startsWith('/ship/') || (r.name.startsWith('ship-') && r.name !== 'ship'))).toEqual([])
  })
})
