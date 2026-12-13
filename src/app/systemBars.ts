/**
 * Android system bars follow the theme (DESIGN.md Night rule 2): light icons for Dark and Night,
 * dark icons for Day; in Night the status bar is hidden, because its white icons cannot be
 * recoloured. The app bar keeps the inset either way, so nothing jumps. No-op on the web.
 *
 * The navigation bar is painted from the theme's `--color-bg` on every theme change. Android 15+
 * draws the app edge to edge, so the WebView already shows behind it; before 15 (API < 35) the
 * window keeps its own bar colour, which would otherwise stay the black launch colour in Day.
 * `NavigationBarColor` is the small native plugin registered in MainActivity.
 */
import { registerPlugin } from '@capacitor/core'

import { isNative } from '@/data/platform/capacitor'
import { reportWarning } from '@/data/platform/errorReporting'
import type { Theme } from '@/design/theme'

export interface SystemBarsPlan {
  /** Capacitor StatusBar style: DARK = light icons for dark backgrounds, LIGHT = dark icons. */
  style: 'DARK' | 'LIGHT'
  visible: boolean
}

export function systemBarsFor(theme: Theme): SystemBarsPlan {
  switch (theme) {
    case 'day':
      return { style: 'LIGHT', visible: true }
    case 'dark':
      return { style: 'DARK', visible: true }
    case 'night':
      return { style: 'DARK', visible: false }
  }
}

interface NavigationBarColorPlugin {
  /** `color` as #RRGGBB; `darkIcons` for a light bar. Colour applies below Android 15 only. */
  setColor(options: { color: string; darkIcons: boolean }): Promise<void>
}

const NavigationBarColor = registerPlugin<NavigationBarColorPlugin>('NavigationBarColor')

/** Same values as tokens.css `--color-bg`; used only if the custom property cannot be read. */
const BG_FALLBACK: Record<Theme, string> = { day: '#EAF1F8', dark: '#07192F', night: '#000000' }

/** The painted theme's `--color-bg` as #RRGGBB (the token is opaque hex in every theme). */
export function navigationBarColorFor(theme: Theme, root: Element | null = typeof document === 'undefined' ? null : document.documentElement): string {
  const value = root ? getComputedStyle(root).getPropertyValue('--color-bg').trim() : ''
  return /^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : BG_FALLBACK[theme]
}

export async function applySystemBars(theme: Theme, native: boolean = isNative()): Promise<void> {
  if (!native) return
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar')
    const plan = systemBarsFor(theme)
    await StatusBar.setStyle({ style: plan.style === 'DARK' ? Style.Dark : Style.Light })
    if (plan.visible) await StatusBar.show()
    else await StatusBar.hide()
  } catch (err) {
    reportWarning(err, { source: 'shell.systemBars', theme })
  }
  try {
    await NavigationBarColor.setColor({ color: navigationBarColorFor(theme), darkIcons: theme === 'day' })
  } catch (err) {
    reportWarning(err, { source: 'shell.navigationBar', theme })
  }
}
