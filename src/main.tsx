import '@/design/fonts.css'
import '@/design/tokens.css'
import '@/design/motion.css'
import '@/app/app.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { installMotionTier } from '@/design/motionTier'
import { initTheme, readInitialTheme } from '@/design/theme'
import { initI18n } from '@/i18n'

import { App } from './app/App'
import { installInstantThemeSwitch } from './app/instantThemeSwitch'

// Paint the mirrored theme before React renders (index.html already did it before first paint;
// this also sets color-scheme and theme-color from the tokens and primes the theme store).
installInstantThemeSwitch() // every later theme change is an instant cut, never a cross-fade
initTheme(readInitialTheme()) // readInitialTheme() + applyTheme() via the theme store
// data-motion="rich" on tablets (shorter screen side >= 600 dp) with motion allowed, else "base";
// kept current on resize, rotation and a reduced-motion change (DESIGN.md §9 Motion tiers).
installMotionTier()

// The splash and the boot error screen need words before the stored language is known.
void initI18n(typeof navigator === 'undefined' ? undefined : navigator.language).finally(() => {
  const root = document.getElementById('root')
  if (!root) return
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
