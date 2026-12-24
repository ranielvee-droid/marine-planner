/**
 * The colours of the blue look (src/design/tokens.css), recomputed: text pairs at 4.5:1 or more, control
 * edges and tile glyphs at 3:1 or more, white text on every stop of the gradients that carry text. Also:
 * one light look (no theme blocks, no dark scheme), and literal colours only in tokens.css.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const ROOT = resolve(__dirname, '../../..')
const css = readFileSync(join(ROOT, 'src/design/tokens.css'), 'utf8')

const TOKENS = Object.fromEntries([...css.matchAll(/^\s*--color-([\w-]+):\s*(#[0-9A-Fa-f]{6})/gm)].map((m) => [m[1], m[2]])) as Record<string, string>

function token(name: string): string {
  const value = TOKENS[name]
  if (!value) throw new Error(`no --color-${name} in tokens.css`)
  return value
}

/** The hex stops of `--gradient-<name>`. */
function stops(name: string): string[] {
  const line = new RegExp(`--gradient-${name}:\\s*linear-gradient\\(([^;]+)\\);`).exec(css)?.[1]
  const found = line?.match(/#[0-9A-Fa-f]{6}/g)
  if (!found?.length) throw new Error(`no --gradient-${name} in tokens.css`)
  return found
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

const GROUNDS = ['bg', 'surface', 'surface-inset', 'bg-sunken']

describe('text contrast', () => {
  it.each(GROUNDS)('text, muted, faint and accent text clear 4.5:1 on %s', (ground) => {
    for (const ink of ['text', 'text-muted', 'text-faint', 'accent-text', 'numeral-fg']) {
      expect(contrast(token(ink), token(ground)), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('body text clears 7:1 where it is read most (the ground and white cards)', () => {
    for (const ground of ['bg', 'surface']) expect(contrast(token('text'), token(ground))).toBeGreaterThanOrEqual(7)
  })

  it('selected rows, chips and tonal buttons', () => {
    for (const ground of ['accent-muted', 'accent-muted-pressed', 'selection', 'state-hover', 'state-pressed']) {
      expect(contrast(token('accent-text'), token(ground)), ground).toBeGreaterThanOrEqual(4.5)
      expect(contrast(token('text'), token(ground)), ground).toBeGreaterThanOrEqual(4.5)
    }
    expect(contrast(token('text-muted'), token('selection'))).toBeGreaterThanOrEqual(4.5)
  })

  it('white on the accent, and the snackbar', () => {
    expect(contrast(token('on-accent'), token('accent'))).toBeGreaterThanOrEqual(4.5)
    expect(contrast(token('on-accent'), token('accent-pressed'))).toBeGreaterThanOrEqual(4.5)
    expect(contrast(token('text-inverse'), token('surface-inverse'))).toBeGreaterThanOrEqual(4.5)
    expect(contrast(token('inverse-action'), token('surface-inverse'))).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['ok', 'due', 'overdue', 'info'])('the %s status placard, soft and solid, and its text on white and on the ground', (status) => {
    expect(contrast(token(`status-${status}-fg`), token(`status-${status}-bg`))).toBeGreaterThanOrEqual(4.5)
    expect(contrast(token(`status-${status}-on-solid`), token(`status-${status}-solid`))).toBeGreaterThanOrEqual(4.5)
    for (const ground of ['surface', 'bg']) expect(contrast(token(`status-${status}-fg`), token(ground)), ground).toBeGreaterThanOrEqual(4.5)
  })
})

describe('gradients', () => {
  it('white text clears 4.5:1 on every stop that carries text; the muted hero ink too', () => {
    for (const name of ['hero', 'accent', 'accent-pressed', 'danger', 'stat-blue', 'stat-indigo', 'stat-teal', 'stat-ok', 'stat-overdue']) {
      for (const stop of stops(name)) expect(contrast('#FFFFFF', stop), `white on ${name} ${stop}`).toBeGreaterThanOrEqual(4.5)
    }
    for (const stop of stops('hero')) expect(contrast(token('on-hero-muted'), stop), stop).toBeGreaterThanOrEqual(4.5)
  })

  it('the amber tile carries dark ink, never white', () => {
    for (const stop of stops('stat-due')) expect(contrast(token('on-amber'), stop), stop).toBeGreaterThanOrEqual(7)
  })

  it('icon tiles: a white 24 dp glyph at the centre of the tile clears 3:1', () => {
    for (const name of ['tile-azure', 'tile-indigo', 'tile-teal', 'tile-navy']) {
      const [from, to] = stops(name) as [string, string]
      const mid = `#${[1, 3, 5].map((i) => Math.round((parseInt(from.slice(i, i + 2), 16) + parseInt(to.slice(i, i + 2), 16)) / 2).toString(16).padStart(2, '0')).join('')}`
      expect(contrast('#FFFFFF', mid), name).toBeGreaterThanOrEqual(3)
    }
  })
})

describe('control edges and focus', () => {
  it('field and box edges, strong borders and the focus ring clear 3:1', () => {
    for (const ground of ['surface', 'bg', 'surface-inset']) {
      expect(contrast(token('edge'), token(ground)), `edge on ${ground}`).toBeGreaterThanOrEqual(3)
      expect(contrast(token('border-strong'), token(ground)), `border-strong on ${ground}`).toBeGreaterThanOrEqual(3)
      expect(contrast(token('focus-ring'), token(ground)), `focus on ${ground}`).toBeGreaterThanOrEqual(3)
      expect(contrast(token('accent'), token(ground)), `accent on ${ground}`).toBeGreaterThanOrEqual(3)
    }
    for (const stop of stops('hero')) expect(contrast('#FFFFFF', stop)).toBeGreaterThanOrEqual(3)
  })
})

describe('one light look', () => {
  it('has no theme blocks and asks for the light scheme', () => {
    expect(css).not.toMatch(/data-theme|prefers-color-scheme/)
    expect(css).toMatch(/color-scheme:\s*light;/)
  })

  it('index.html, the Android colours and the Capacitor config use the same ground and accent', () => {
    const html = readFileSync(join(ROOT, 'index.html'), 'utf8')
    expect(/name="theme-color" content="(#[0-9A-Fa-f]{6})"/.exec(html)?.[1]).toBe(token('bg'))
    expect(html).toMatch(/name="color-scheme" content="light"/)
    const android = readFileSync(join(ROOT, 'android/app/src/main/res/values/colors.xml'), 'utf8')
    expect(android).toContain(`<color name="token_bg">${token('bg')}</color>`)
    expect(android).toContain(`<color name="token_accent">${token('accent')}</color>`)
    const capacitor = readFileSync(join(ROOT, 'capacitor.config.ts'), 'utf8')
    expect(capacitor).toContain(`GROUND = '${token('bg')}'`)
    expect(capacitor).toContain(`ACCENT = '${token('accent')}'`)
  })

  it('src holds no literal colour outside tokens.css, and nothing of the old themes', () => {
    const files: string[] = []
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name)
        if (statSync(path).isDirectory()) {
          if (name !== '__tests__' && name !== 'test') walk(path)
        } else if (/\.(tsx?|css)$/.test(name) && !/\.test\./.test(name) && name !== 'tokens.css') files.push(path)
      }
    }
    walk(join(ROOT, 'src'))
    const themed = files.filter((file) => /data-theme|useThemeStore|ThemeSwitcher|\bnight:|\bdark:/.test(readFileSync(file, 'utf8'))).map((f) => relative(ROOT, f))
    expect(themed).toEqual([])
    const literal = files.filter((file) => /className=[^\n]*\[#[0-9A-Fa-f]{3,8}\]/.test(readFileSync(file, 'utf8'))).map((f) => relative(ROOT, f))
    expect(literal).toEqual([])
  })
})
