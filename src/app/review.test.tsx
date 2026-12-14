/**
 * Adversarial tests from the shell review: theme cut, first-paint script, auto-lock with settings
 * changed after boot, scheduler after onboarding, Back under the lock, initial URL in hash mode,
 * toast offsets, contrast of the shell's own text pairs, i18n completeness, crash heading level.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getAllSettings, patchSetting } from '@/data/repositories'
import { resetLockStore } from '@/data/security'
import { useThemeStore } from '@/design/theme'
import { initI18n } from '@/i18n'
import { makeTestDb, renderWithProviders } from '@/test/utils'

import { createAppStateHandler } from './boot'
import { RouteErrorScreen } from './ErrorBoundary'
import { prepareInitialUrl } from './initialUrl'
import { installInstantThemeSwitch, THEME_SWITCHING_ATTR } from './instantThemeSwitch'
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
// Theme switch is an instant cut (DESIGN.md §9, Night rule 10)
// ---------------------------------------------------------------------------------------------

describe('instant theme switch', () => {
  it('marks <html> BEFORE the theme is painted and clears the mark two frames later', () => {
    const root = document.documentElement
    const frames: Array<() => void> = []
    const seen: boolean[] = []
    const original = useThemeStore.getState().setTheme
    const spy = vi.fn((theme: Parameters<typeof original>[0]) => {
      seen.push(root.hasAttribute(THEME_SWITCHING_ATTR))
      original(theme)
    })
    useThemeStore.setState({ setTheme: spy })
    const restore = installInstantThemeSwitch({ root, nextFrame: (cb) => frames.push(cb) })
    try {
      useThemeStore.getState().setTheme('night')
      expect(spy).toHaveBeenCalledWith('night')
      expect(seen).toEqual([true])
      expect(root.dataset.theme).toBe('night')
      expect(root.hasAttribute(THEME_SWITCHING_ATTR)).toBe(true)
      frames.shift()?.()
      expect(root.hasAttribute(THEME_SWITCHING_ATTR)).toBe(true)
      frames.shift()?.()
      expect(root.hasAttribute(THEME_SWITCHING_ATTR)).toBe(false)
    } finally {
      restore()
      useThemeStore.setState({ setTheme: original })
    }
  })

  it('covers the one-tap cycle too, and installing twice does not wrap twice', () => {
    const root = document.documentElement
    const frames: Array<() => void> = []
    const original = useThemeStore.getState().setTheme
    const restoreA = installInstantThemeSwitch({ root, nextFrame: (cb) => frames.push(cb) })
    const wrapped = useThemeStore.getState().setTheme
    const restoreB = installInstantThemeSwitch({ root, nextFrame: (cb) => frames.push(cb) })
    expect(useThemeStore.getState().setTheme).toBe(wrapped)
    useThemeStore.getState().setTheme('day')
    useThemeStore.getState().cycle()
    expect(root.dataset.theme).toBe('dark')
    expect(root.hasAttribute(THEME_SWITCHING_ATTR)).toBe(true)
    // Only the newest switch clears the mark.
    frames.splice(0).forEach((cb) => cb())
    frames.splice(0).forEach((cb) => cb())
    expect(root.hasAttribute(THEME_SWITCHING_ATTR)).toBe(false)
    restoreB()
    restoreA()
    expect(useThemeStore.getState().setTheme).toBe(original)
  })

  it('app.css turns every transition off while the mark is set', () => {
    const css = read('src/app/app.css')
    expect(css).toMatch(/html\[data-theme-switching\] \*[\s\S]*?transition:\s*none !important/)
  })
})

// ---------------------------------------------------------------------------------------------
// index.html first-paint script (Night rule 10 + theme-color)
// ---------------------------------------------------------------------------------------------

function tokenBg(theme: string): string {
  const css = read('src/design/tokens.css')
  const start = css.indexOf(`\n[data-theme="${theme}"] {`)
  const block = css.slice(start, css.indexOf('}', start))
  const match = /--color-bg:\s*(#[0-9A-Fa-f]{6})/.exec(block)
  if (!match?.[1]) throw new Error(`no bg for ${theme}`)
  return match[1].toUpperCase()
}

function runFirstPaintScript(): void {
  const html = read('index.html')
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1]
  if (!script) throw new Error('inline script missing')
  new Function(script)()
}

describe('index.html first-paint script', () => {
  beforeEach(() => {
    let meta = document.head.querySelector('meta[name="theme-color"]')
    if (!meta) {
      meta = document.createElement('meta')
      meta.setAttribute('name', 'theme-color')
      document.head.appendChild(meta)
    }
    meta.setAttribute('content', 'unset')
  })
  afterEach(() => localStorage.removeItem('sa.theme'))

  it.each(['day', 'dark', 'night'])('paints %s and sets theme-color to that theme’s bg token', (theme) => {
    localStorage.setItem('sa.theme', theme)
    runFirstPaintScript()
    expect(document.documentElement.dataset.theme).toBe(theme)
    expect(document.head.querySelector('meta[name="theme-color"]')?.getAttribute('content')?.toUpperCase()).toBe(tokenBg(theme))
  })

  it('never resolves `auto` (or junk) to night', () => {
    for (const stored of ['auto', 'NIGHT', 'night ', 'garbage']) {
      localStorage.setItem('sa.theme', stored)
      runFirstPaintScript()
      expect(document.documentElement.dataset.theme).not.toBe('night')
    }
  })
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
    expect(toastOffsetFor(true, true, false)).toBe(TOAST_OFFSET_ABOVE_NAV)
    expect(toastOffsetFor(true, true, true)).toBe(TOAST_OFFSET_ABOVE_FAB)
    expect(toastOffsetFor(true, false, true)).toBe(TOAST_OFFSET_DEFAULT)
    expect(toastOffsetFor(false, true, false)).toBe(TOAST_OFFSET_DEFAULT)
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
// Contrast of the shell's own text pairs, computed from tokens.css
// ---------------------------------------------------------------------------------------------

function themeTokens(theme: string): Record<string, string> {
  const css = read('src/design/tokens.css')
  const start = css.indexOf(`\n[data-theme="${theme}"] {`)
  const block = css.slice(start, css.indexOf('}', start))
  return Object.fromEntries([...block.matchAll(/--color-([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]))
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

describe('shell text contrast (tokens.css)', () => {
  // [foreground, background, where]
  const PAIRS: Array<[string, string, string]> = [
    ['text', 'bg', 'app bar title'],
    ['text-muted', 'bg', 'offline badge, empty-state body'],
    ['text-muted', 'bg', 'bottom-nav and rail labels (flat bars on the panel)'],
    ['accent-text', 'bg', 'selected bottom-nav and rail label'],
    ['text-muted', 'surface-inset', 'unselected theme-control word in its inset track'],
    ['accent-text', 'surface-raised', 'selected theme-control word on its raised key'],
    ['accent-text', 'accent-muted', 'selected nav icon in its pill'],
    ['text', 'surface', 'list rows'],
    ['text-muted', 'surface', 'list supporting text'],
  ]

  it.each(['day', 'dark', 'night'])('%s: every shell text pair clears 4.5:1 (Day: 7:1)', (theme) => {
    const tokens = themeTokens(theme)
    const floor = theme === 'day' ? 7 : 4.5
    for (const [fg, bg, where] of PAIRS) {
      const ratio = contrast(tokens[fg] ?? '', tokens[bg] ?? '')
      expect(ratio, `${theme} ${fg} on ${bg} (${where})`).toBeGreaterThanOrEqual(floor)
    }
  })

  it('the soft panel lets Day rail labels use text-muted: the rail is flat on bg, no longer bg-sunken', () => {
    const day = themeTokens('day')
    expect(contrast(day['text-muted'] ?? '', day.bg ?? '')).toBeGreaterThanOrEqual(7)
    expect(read('src/app/shell/NavRail.tsx')).toMatch(/border-divider bg-bg /)
    expect(read('src/app/shell/NavRail.tsx')).not.toContain('day:text-text')
  })

  it('night tokens used by the shell are red-only', () => {
    const night = themeTokens('night')
    for (const key of ['bg', 'bg-sunken', 'surface', 'text', 'text-muted', 'accent-text', 'accent-muted', 'border', 'divider', 'focus-ring']) {
      expect(night[key], key).toMatch(/^#[0-9A-F]{2}0000$/i)
    }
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
      'src/app/shell/NavRail.tsx',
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
