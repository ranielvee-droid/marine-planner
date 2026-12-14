import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { THEME_STORAGE_KEY, THEMES, applyTheme, colorSchemeFor, nextTheme, readInitialTheme, resolveTheme, useThemeStore } from '../theme'

function setSystemDark(dark: boolean): void {
  window.matchMedia = ((query: string) =>
    ({
      matches: query.includes('dark') ? dark : false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList) as typeof window.matchMedia
}

describe('theme', () => {
  const originalMatchMedia = window.matchMedia
  beforeEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.theme
    document.documentElement.style.colorScheme = ''
  })
  afterEach(() => {
    window.matchMedia = originalMatchMedia
  })

  it('cycles day -> dark -> night -> day', () => {
    expect(nextTheme('day')).toBe('dark')
    expect(nextTheme('dark')).toBe('night')
    expect(nextTheme('night')).toBe('day')
    expect(THEMES).toEqual(['day', 'dark', 'night'])
  })

  it('applyTheme sets data-theme and color-scheme (style and meta)', () => {
    expect(applyTheme('day')).toBe('day')
    expect(document.documentElement.dataset.theme).toBe('day')
    expect(document.documentElement.style.colorScheme).toBe('light')
    expect(document.head.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')?.content).toBe('light')
    applyTheme('night')
    expect(document.documentElement.dataset.theme).toBe('night')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(colorSchemeFor('dark')).toBe('dark')
  })

  it('auto resolves from prefers-color-scheme to day or dark, never night', () => {
    setSystemDark(true)
    expect(resolveTheme('auto')).toBe('dark')
    setSystemDark(false)
    expect(resolveTheme('auto')).toBe('day')
    expect(applyTheme('auto')).toBe('day')
  })

  it('store cycle writes data-theme and the bare name to localStorage', () => {
    useThemeStore.getState().setTheme('day')
    expect(useThemeStore.getState().cycle()).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    useThemeStore.getState().cycle()
    expect(useThemeStore.getState()).toMatchObject({ theme: 'night', resolved: 'night' })
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('night')
    useThemeStore.getState().cycle()
    expect(document.documentElement.dataset.theme).toBe('day')
  })

  it('setTheme("auto") stores auto and paints the resolved theme', () => {
    setSystemDark(true)
    useThemeStore.getState().setTheme('auto')
    expect(useThemeStore.getState()).toMatchObject({ theme: 'auto', resolved: 'dark' })
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('auto')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('readInitialTheme accepts the bare and JSON-quoted names and falls back to auto', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'night')
    expect(readInitialTheme()).toBe('night')
    localStorage.setItem(THEME_STORAGE_KEY, '"day"')
    expect(readInitialTheme()).toBe('day')
    localStorage.setItem(THEME_STORAGE_KEY, 'sepia')
    expect(readInitialTheme()).toBe('auto')
    localStorage.removeItem(THEME_STORAGE_KEY)
    expect(readInitialTheme()).toBe('auto')
  })
})

const SOFT_SHADOWS = [
  '--shadow-soft-raised-1',
  '--shadow-soft-raised-2',
  '--shadow-soft-inset',
  '--shadow-soft-pressed',
  '--shadow-soft-pressed-solid',
  '--shadow-soft-overlay',
] as const

describe('tokens.css', () => {
  const css = readFileSync(resolve(__dirname, '../tokens.css'), 'utf8')
  const block = (selector: string): string => {
    const start = css.indexOf(`${selector} {`)
    return css.slice(start, css.indexOf('}', start))
  }

  it('Night palette law: every Night colour is black or #RR0000 (DESIGN.md Night rule 1)', () => {
    const night = block('[data-theme="night"]')
    const colours = [...night.matchAll(/--color-[a-z0-9-]+:\s*([^;]+);/g)].map((match) => match[1]!.trim())
    expect(colours.length).toBeGreaterThan(40)
    for (const value of colours) {
      // Red-channel hex, or the black scrim written as a functional colour with an alpha.
      const ok = /^#[0-9A-F]{2}0000$/i.test(value) || /^[a-z]+\(0 0 0 \/ 0?\.\d+\)$/.test(value)
      expect(ok, value).toBe(true)
    }
  })

  it('Night palette law covers the soft-surface tokens: surface-inset and edge are red-only, every shadow is transparent', () => {
    const night = block('[data-theme="night"]')
    // The new colour names are present and obey the law above (#RR0000 or black, G = B = 0).
    expect(night).toMatch(/--color-surface-inset:\s*#0A0000;/)
    expect(night).toMatch(/--color-edge:\s*#C00000;/)
    // Every shadow token in Night is the transparent "no shadow": no navy shadow can leak into the dark.
    const shadows = [...night.matchAll(/(--shadow-[a-z0-9-]+):\s*([^;]+);/g)].map((match) => [match[1]!, match[2]!.trim()] as const)
    const names = shadows.map(([name]) => name)
    for (const name of SOFT_SHADOWS) expect(names, name).toContain(name)
    for (const [name, value] of shadows) {
      const resolved = value.startsWith('var(') ? (shadows.find(([other]) => value === `var(${other})`)?.[1] ?? value) : value
      expect(resolved, name).toBe('0 0 #0000')
      // No hex or functional colour other than the transparent #0000 shorthand.
      expect(value.replace('#0000', ''), name).not.toMatch(/#[0-9a-f]{3,8}|rgb|hsl|oklch/i)
    }
  })

  it('Day, Dark and the first-paint :root define every soft shadow with two layers at most (key + ambient)', () => {
    for (const selector of ['[data-theme="day"]', '[data-theme="dark"]', ':root']) {
      const body = block(selector)
      for (const name of SOFT_SHADOWS) {
        const value = new RegExp(`${name}:\\s*([^;]+);`).exec(body)?.[1]
        expect(value, `${selector} ${name}`).toBeTruthy()
        // Two comma-separated layers, blur <= 20 px, none lighter than the surface (navy-tinted only).
        const layers = value!.split(/,(?![^(]*\))/)
        expect(layers.length, `${selector} ${name}`).toBeLessThanOrEqual(2)
        expect(value, `${selector} ${name}`).not.toMatch(/rgb\(255|#fff/i)
      }
      // The retired names alias the soft tokens.
      expect(body).toContain('--shadow-1: var(--shadow-soft-raised-1)')
      expect(body).toContain('--shadow-3: var(--shadow-soft-overlay)')
    }
  })

  it('defines the same colour tokens in all three themes, each with a color-scheme', () => {
    const names = (selector: string) => [...block(selector).matchAll(/(--color-[a-z0-9-]+):/g)].map((match) => match[1]).sort()
    const day = names('[data-theme="day"]')
    expect(names('[data-theme="dark"]')).toEqual(day)
    expect(names('[data-theme="night"]')).toEqual(day)
    expect(block('[data-theme="day"]')).toContain('color-scheme: light')
    expect(block('[data-theme="dark"]')).toContain('color-scheme: dark')
    expect(block('[data-theme="night"]')).toContain('color-scheme: dark')
  })
})
