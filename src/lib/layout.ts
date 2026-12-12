import { useSyncExternalStore } from 'react'

/** Material window-size-class thresholds in CSS px (1 px = 1 dp in the WebView). */
export const BREAKPOINTS = { medium: 600, expanded: 840, large: 1200 } as const

export type WindowClass = 'compact' | 'medium' | 'expanded' | 'large'

export const WINDOW_CLASSES: readonly WindowClass[] = ['compact', 'medium', 'expanded', 'large']

export function getWindowClass(widthPx: number): WindowClass {
  if (!Number.isFinite(widthPx)) return 'compact'
  if (widthPx >= BREAKPOINTS.large) return 'large'
  if (widthPx >= BREAKPOINTS.expanded) return 'expanded'
  if (widthPx >= BREAKPOINTS.medium) return 'medium'
  return 'compact'
}

/** How many side-by-side panels the shell shows for a class. */
export function panelsFor(windowClass: WindowClass): 1 | 2 | 3 {
  switch (windowClass) {
    case 'compact':
      return 1
    case 'medium':
      return 2
    case 'expanded':
    case 'large':
      return 3
  }
}

/** Media queries matching the breakpoints, for CSS parity and the hook below. */
export const WINDOW_CLASS_QUERIES = {
  medium: `(min-width: ${BREAKPOINTS.medium}px)`,
  expanded: `(min-width: ${BREAKPOINTS.expanded}px)`,
  large: `(min-width: ${BREAKPOINTS.large}px)`,
} as const

const QUERY_LIST = [WINDOW_CLASS_QUERIES.medium, WINDOW_CLASS_QUERIES.expanded, WINDOW_CLASS_QUERIES.large]

function hasMatchMedia(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
}

function readWindowClass(): WindowClass {
  if (typeof window === 'undefined') return 'compact'
  if (hasMatchMedia()) {
    if (window.matchMedia(WINDOW_CLASS_QUERIES.large).matches) return 'large'
    if (window.matchMedia(WINDOW_CLASS_QUERIES.expanded).matches) return 'expanded'
    if (window.matchMedia(WINDOW_CLASS_QUERIES.medium).matches) return 'medium'
    return 'compact'
  }
  return getWindowClass(window.innerWidth)
}

function subscribe(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  if (hasMatchMedia()) {
    const lists = QUERY_LIST.map((query) => window.matchMedia(query))
    for (const list of lists) list.addEventListener('change', onChange)
    return () => {
      for (const list of lists) list.removeEventListener('change', onChange)
    }
  }
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

const getServerSnapshot = (): WindowClass => 'compact'

/**
 * Current window class, updated through matchMedia change events (resize fallback
 * where matchMedia is missing). Safe to call during server rendering: returns `compact`.
 */
export function useWindowClass(): WindowClass {
  return useSyncExternalStore(subscribe, readWindowClass, getServerSnapshot)
}
