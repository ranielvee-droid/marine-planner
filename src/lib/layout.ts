import { useSyncExternalStore } from 'react'

/** Material window-size-class thresholds in CSS px (1 px = 1 dp in the WebView). */
export const BREAKPOINTS = { medium: 600, expanded: 840, large: 1200 } as const

export type WindowClass = 'compact' | 'medium' | 'expanded' | 'large'

export const WINDOW_CLASSES: readonly WindowClass[] = ['compact', 'medium', 'expanded', 'large']

export function getWindowClass(widthPx: number): WindowClass {
  if (Number.isNaN(widthPx)) return 'compact'
  if (widthPx >= BREAKPOINTS.large) return 'large'
  if (widthPx >= BREAKPOINTS.expanded) return 'expanded'
  if (widthPx >= BREAKPOINTS.medium) return 'medium'
  return 'compact'
}

/**
 * Panel fit (DESIGN.md §8): two panels need rail 80 + list 360 + detail 360 = 800 dp; the tool panel
 * needs another 400 (= `BREAKPOINTS.large`). Below 800 a medium window shows one panel (list, then a
 * Back-navigable detail), so no list or detail is ever squeezed under 360 dp.
 */
export const PANEL_FIT = { two: 800, three: BREAKPOINTS.large } as const

/**
 * Upper bound of side-by-side panels per class (the shell's PanelLayout applies the stricter
 * `PANEL_FIT` widths: medium shows two only from 800, the tool panel only from 1200).
 */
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

function subscribeQuery(query: string): (onChange: () => void) => () => void {
  return (onChange) => {
    if (typeof window === 'undefined') return () => {}
    if (hasMatchMedia()) {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    }
    window.addEventListener('resize', onChange)
    return () => window.removeEventListener('resize', onChange)
  }
}

const minWidthSubscribers = new Map<number, (onChange: () => void) => () => void>()

/** True while the window is at least `px` CSS px wide (matchMedia, resize fallback). SSR: false. */
export function useMinWidth(px: number): boolean {
  let subscribeFn = minWidthSubscribers.get(px)
  if (!subscribeFn) {
    subscribeFn = subscribeQuery(`(min-width: ${px}px)`)
    minWidthSubscribers.set(px, subscribeFn)
  }
  const read = (): boolean => {
    if (typeof window === 'undefined') return false
    if (hasMatchMedia()) return window.matchMedia(`(min-width: ${px}px)`).matches
    return window.innerWidth >= px
  }
  return useSyncExternalStore(subscribeFn, read, () => false)
}
