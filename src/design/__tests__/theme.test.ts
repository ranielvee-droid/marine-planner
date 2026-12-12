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
