/**
 * Theme switches are an instant cut (DESIGN.md §9 and Night rule 10): no colour may cross-fade
 * from navy to black, because that emits blue light into a dark bridge for a moment.
 *
 * Components carry `transition-colors` for press feedback, and a theme change alters every colour,
 * so without help each of them would animate into the new theme. `applyTheme()` also reads a
 * computed style, which forces the style update (and starts those transitions) inside `setTheme`
 * itself, before any store subscriber runs. So the shell wraps the store's `setTheme` once at
 * start-up: it sets `data-theme-switching` on <html> first (app.css turns every transition off
 * under it), paints the theme, and clears the attribute two frames later.
 */
import { useThemeStore } from '@/design/theme'

export const THEME_SWITCHING_ATTR = 'data-theme-switching'

const WRAPPED = Symbol.for('sa.instantThemeSwitch')

type SetTheme = ReturnType<typeof useThemeStore.getState>['setTheme']
type Wrapped = SetTheme & { [WRAPPED]?: SetTheme }

export interface InstantThemeSwitchDeps {
  store?: typeof useThemeStore
  root?: HTMLElement | null
  nextFrame?: (callback: () => void) => void
}

const defaultNextFrame = (callback: () => void): void => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => callback())
  else setTimeout(callback, 16)
}

/** Installs the wrapper (idempotent). Returns a function that restores the original `setTheme`. */
export function installInstantThemeSwitch({
  store = useThemeStore,
  root = typeof document === 'undefined' ? null : document.documentElement,
  nextFrame = defaultNextFrame,
}: InstantThemeSwitchDeps = {}): () => void {
  const current = store.getState().setTheme as Wrapped
  if (current[WRAPPED]) return () => store.setState({ setTheme: current[WRAPPED] })
  if (!root) return () => undefined
  const original = current
  let generation = 0
  const wrapped: Wrapped = (theme) => {
    root.setAttribute(THEME_SWITCHING_ATTR, '')
    const mine = ++generation
    try {
      original(theme)
    } finally {
      nextFrame(() =>
        nextFrame(() => {
          if (mine === generation) root.removeAttribute(THEME_SWITCHING_ATTR)
        }),
      )
    }
  }
  wrapped[WRAPPED] = original
  store.setState({ setTheme: wrapped })
  return () => {
    store.setState({ setTheme: original })
    root.removeAttribute(THEME_SWITCHING_ATTR)
  }
}
