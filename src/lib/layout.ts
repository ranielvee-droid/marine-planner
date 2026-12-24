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
 * The full sidebar (244 dp with its margin) needs this much window: from 960 it leaves the content the same
 * 712 dp that the narrow one (88 dp) leaves at 800. Shorter windows (phone landscape) keep the narrow one.
 */
export const SIDEBAR_FULL = { width: 960, height: 600 } as const

/**
 * Panel fit: two panels need the narrow sidebar 88 + list 320 + detail 392 = 800 dp; three need the full
 * sidebar 244 + list 308 + detail 380 + tool 348 = 1280 dp. Below 800 a medium window shows one panel (list,
 * then a Back-navigable detail), so no list is squeezed under 300 dp and no detail under 370.
 */
export const PANEL_FIT = { two: 800, three: 1280 } as const

/**
 * Upper bound of side-by-side panels per class (the shell's PanelLayout applies the stricter
 * `PANEL_FIT` widths: medium shows two only from 800, the tool panel only from 1280).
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
const minHeightSubscribers = new Map<number, (onChange: () => void) => () => void>()

/** True while the window is at least `px` CSS px tall (matchMedia, resize fallback). SSR: false. */
export function useMinHeight(px: number): boolean {
  let subscribeFn = minHeightSubscribers.get(px)
  if (!subscribeFn) {
    subscribeFn = subscribeQuery(`(min-height: ${px}px)`)
    minHeightSubscribers.set(px, subscribeFn)
  }
  const read = (): boolean => {
    if (typeof window === 'undefined') return false
    if (hasMatchMedia()) return window.matchMedia(`(min-height: ${px}px)`).matches
    return window.innerHeight >= px
  }
  return useSyncExternalStore(subscribeFn, read, () => false)
}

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
