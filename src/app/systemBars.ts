/**
 * Android system bars (DESIGN.md "Android"): the app has one light look, so the status bar and the
 * navigation bar carry dark icons on the ground colour. No-op on the web.
 *
 * Android 15+ draws the app edge to edge, so the WebView already shows behind the bars; before 15
 * (API < 35) the window keeps its own bar colour, which would otherwise stay the launch colour.
 * `NavigationBarColor` is the small native plugin registered in MainActivity.
 */
import { registerPlugin } from '@capacitor/core'

import { isNative } from '@/data/platform/capacitor'
import { reportWarning } from '@/data/platform/errorReporting'

interface NavigationBarColorPlugin {
  /** `color` as #RRGGBB; `darkIcons` for a light bar. Colour applies below Android 15 only. */
  setColor(options: { color: string; darkIcons: boolean }): Promise<void>
}

const NavigationBarColor = registerPlugin<NavigationBarColorPlugin>('NavigationBarColor')

/** Same value as tokens.css `--color-bg`; used only if the custom property cannot be read. */
const BG_FALLBACK = '#EDF2FB'

/** `--color-bg` as #RRGGBB. */
export function navigationBarColor(root: Element | null = typeof document === 'undefined' ? null : document.documentElement): string {
  const value = root ? getComputedStyle(root).getPropertyValue('--color-bg').trim() : ''
  return /^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : BG_FALLBACK
}

export async function applySystemBars(native: boolean = isNative()): Promise<void> {
  if (!native) return
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar')
    // Capacitor's Style.Light = dark icons for a light background.
    await StatusBar.setStyle({ style: Style.Light })
    await StatusBar.show()
  } catch (err) {
    reportWarning(err, { source: 'shell.systemBars' })
  }
  try {
    await NavigationBarColor.setColor({ color: navigationBarColor(), darkIcons: true })
  } catch (err) {
    reportWarning(err, { source: 'shell.navigationBar' })
  }
}
