/**
 * Android system bars follow the theme (DESIGN.md Night rule 2): light icons for Dark and Night,
 * dark icons for Day; in Night the status bar is hidden, because its white icons cannot be
 * recoloured. The app bar keeps the inset either way, so nothing jumps. No-op on the web.
 */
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
}
