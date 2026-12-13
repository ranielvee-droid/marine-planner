import { isRootPath } from './navItems'

export type BackDecision = { type: 'closed-overlay' } | { type: 'minimize' } | { type: 'back' } | { type: 'home' }

export interface BackInput {
  pathname: string
  /** React Router's history index (`history.state.idx`): 0 means nothing to go back to. */
  historyIndex: number | null
  /** Closes the newest dialog/sheet; true when one was closed. */
  closeTopOverlay: () => boolean
  /** The whole-app lock screen is up: Back leaves the app, it never navigates underneath the lock. */
  appLocked?: boolean
}

/**
 * Android Back (DESIGN.md §9): close the top sheet or dialog first; at a root tab leave the app
 * (minimise, never trap); otherwise go back in history, or to Home when the screen was opened
 * directly with no history behind it.
 */
export function decideBack({ pathname, historyIndex, closeTopOverlay, appLocked = false }: BackInput): BackDecision {
  if (appLocked) return { type: 'minimize' }
  if (closeTopOverlay()) return { type: 'closed-overlay' }
  if (isRootPath(pathname)) return { type: 'minimize' }
  if (historyIndex !== null && historyIndex > 0) return { type: 'back' }
  return { type: 'home' }
}

export interface BackEffects {
  navigate: (to: number | string, options?: { replace?: boolean }) => void
  minimize: () => void
}

export function runBack(decision: BackDecision, effects: BackEffects): void {
  switch (decision.type) {
    case 'closed-overlay':
      return
    case 'minimize':
      effects.minimize()
      return
    case 'back':
      effects.navigate(-1)
      return
    case 'home':
      effects.navigate('/', { replace: true })
      return
  }
}

/** React Router stores its index in `history.state.idx`. */
export function readHistoryIndex(state: unknown = typeof history === 'undefined' ? null : history.state): number | null {
  if (state && typeof state === 'object' && 'idx' in state && typeof (state as { idx: unknown }).idx === 'number') return (state as { idx: number }).idx
  return null
}
