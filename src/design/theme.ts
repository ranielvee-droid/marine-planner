/**
 * Theme runtime (DESIGN.md, Night red rules 10; docs/architecture.md §6).
 *
 * - `Theme` is what is painted: `day | dark | night` (written to `<html data-theme>`).
 * - `ThemePreference` is what the user stored: a `Theme` or `auto`. `auto` follows
 *   `prefers-color-scheme` between Day and Dark only. Night never switches on by itself.
 * - `localStorage['sa.theme']` mirrors the preference as the bare name (`night`, not `"night"`),
 *   so `main.tsx` can paint the right theme before React mounts. The shell also persists the
 *   preference to the `theme` setting; the setting wins at boot.
 *
 * No literal colours here: `<meta name="theme-color">` is read back from the `--color-bg` token.
 */
import { create } from 'zustand'

import type { Theme as ThemeSetting } from '@/domain/types'

export const THEMES = ['day', 'dark', 'night'] as const
export type Theme = (typeof THEMES)[number]
export type ThemePreference = ThemeSetting

export const THEME_STORAGE_KEY = 'sa.theme'

const PREFERENCES: readonly string[] = [...THEMES, 'auto']

export function isTheme(value: unknown): value is Theme {
  return typeof value === 'string' && (THEMES as readonly string[]).includes(value)
}

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && PREFERENCES.includes(value)
}

/**
 * day -> dark -> night -> day: the store's legacy `cycle()`. No shell control uses it: the app bar,
 * the rail and onboarding carry the three-way ThemeSwitcher (DESIGN.md Night rule 10). A single-button
 * control must use `stepTheme`, which never passes through Day when leaving Night.
 */
export function nextTheme(theme: Theme): Theme {
  switch (theme) {
    case 'day':
      return 'dark'
    case 'dark':
      return 'night'
    case 'night':
      return 'day'
  }
}

/** The single-button step: day -> dark -> night -> dark. Leaving Night never flashes Day on a dark bridge. */
export function stepTheme(theme: Theme): Theme {
  switch (theme) {
    case 'day':
      return 'dark'
    case 'dark':
      return 'night'
    case 'night':
      return 'dark'
  }
}

const DARK_QUERY = '(prefers-color-scheme: dark)'

function systemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true
  return window.matchMedia(DARK_QUERY).matches
}

/** `auto` -> `dark` when the system prefers dark, else `day`. Never `night`. */
export function resolveTheme(preference: ThemePreference): Theme {
  if (preference === 'auto') return systemPrefersDark() ? 'dark' : 'day'
  return preference
}

export function colorSchemeFor(theme: Theme): 'light' | 'dark' {
  return theme === 'day' ? 'light' : 'dark'
}

function setMeta(name: string, content: string): void {
  if (typeof document === 'undefined') return
  let meta = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = name
    document.head.appendChild(meta)
  }
  meta.content = content
}

/**
 * Paints a theme: `data-theme`, `color-scheme` (style + meta) and `theme-color` (from `--color-bg`).
 * Instant: no transition runs between themes (DESIGN.md Motion). Accepts `auto` and resolves it.
 * Returns the theme applied.
 */
export function applyTheme(theme: ThemePreference, root: HTMLElement | null = typeof document === 'undefined' ? null : document.documentElement): Theme {
  const resolved = resolveTheme(theme)
  if (!root) return resolved
  root.dataset.theme = resolved
  const scheme = colorSchemeFor(resolved)
  root.style.colorScheme = scheme
  setMeta('color-scheme', scheme)
  const bg = typeof getComputedStyle === 'function' ? getComputedStyle(root).getPropertyValue('--color-bg').trim() : ''
  if (bg) setMeta('theme-color', bg)
  return resolved
}

function readStorage(): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(THEME_STORAGE_KEY)
  } catch {
    return null
  }
}

function writeStorage(value: ThemePreference): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(THEME_STORAGE_KEY, value)
  } catch {
    // Storage can be unavailable (private mode); the setting is still persisted by the shell.
  }
}

/** The preference mirrored in localStorage (bare name), or `auto`. For `main.tsx` before React mounts. */
export function readInitialTheme(): ThemePreference {
  const stored = readStorage()?.trim().replace(/^"|"$/g, '')
  return isThemePreference(stored) ? stored : 'auto'
}

export interface ThemeState {
  /** The stored preference (may be `auto`). */
  theme: ThemePreference
  /** What is painted now. */
  resolved: Theme
  setTheme: (theme: ThemePreference) => void
  /** One-tap cycle from the painted theme: day -> dark -> night -> day. */
  cycle: () => Theme
}

let systemQuery: MediaQueryList | null = null
const onSystemChange = (): void => {
  const state = useThemeStore.getState()
  if (state.theme !== 'auto') return
  useThemeStore.setState({ resolved: applyTheme('auto') })
}

function watchSystem(active: boolean): void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
  if (active && !systemQuery) {
    systemQuery = window.matchMedia(DARK_QUERY)
    systemQuery.addEventListener?.('change', onSystemChange)
  } else if (!active && systemQuery) {
    systemQuery.removeEventListener?.('change', onSystemChange)
    systemQuery = null
  }
}

export const useThemeStore = create<ThemeState>((set, get) => {
  const initial = readInitialTheme()
  return {
    theme: initial,
    resolved: resolveTheme(initial),
    setTheme: (theme) => {
      const resolved = applyTheme(theme)
      writeStorage(theme)
      watchSystem(theme === 'auto')
      set({ theme, resolved })
    },
    cycle: () => {
      const next = nextTheme(get().resolved)
      get().setTheme(next)
      return next
    },
  }
})

/** Called once by main.tsx: paints the mirrored preference before React renders. */
export function initTheme(preference: ThemePreference = readInitialTheme()): Theme {
  useThemeStore.getState().setTheme(preference)
  return useThemeStore.getState().resolved
}
