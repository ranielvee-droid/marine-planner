import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react'

function subscribeQuery(query: string): (onChange: () => void) => () => void {
  return (onChange) => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
    const list = window.matchMedia(query)
    list.addEventListener('change', onChange)
    return () => list.removeEventListener('change', onChange)
  }
}

const subscribers = new Map<string, (onChange: () => void) => () => void>()

/** True while `query` matches (matchMedia; false where there is none). */
export function useMediaQuery(query: string): boolean {
  let subscribe = subscribers.get(query)
  if (!subscribe) {
    subscribe = subscribeQuery(query)
    subscribers.set(query, subscribe)
  }
  const read = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches
  return useSyncExternalStore(subscribe, read, () => false)
}

/** Below this height (phone landscape) the register keeps only search and the Filter pill above the rows. */
export const SHORT_WINDOW_QUERY = '(max-height: 499px)'
/** From this width the phone's extended FAB clears the status placards at the left of the rows. */
export const EXTENDED_FAB_QUERY = '(min-width: 400px)'
/** From this height the two-panel detail can pin a 200 dp scan preview and still show the form under it. */
export const TALL_WINDOW_QUERY = '(min-height: 700px)'

function scrollParent(node: HTMLElement | null): HTMLElement | null {
  let current = node?.parentElement ?? null
  while (current) {
    const style = window.getComputedStyle(current)
    if (/(auto|scroll)/.test(style.overflowY)) return current
    current = current.parentElement
  }
  return null
}

/** The phone FAB: extended at the top of the list, an icon FAB once scrolled, hidden while scrolling down. */
export type FabState = 'extended' | 'icon' | 'hidden'

/**
 * The phone's FAB as the list scrolls: extended ("Add document") at the top, hidden while the list
 * scrolls down (the officer is reading), and back as a 56 dp icon FAB on any scroll up, so it covers
 * as little of the rows as it can. Listens to the nearest scrolling ancestor.
 */
export function useFabOnScroll(anchor: RefObject<HTMLElement | null>, enabled: boolean): FabState {
  const [state, setState] = useState<FabState>('extended')
  useEffect(() => {
    if (!enabled) return
    const scroller = scrollParent(anchor.current)
    if (!scroller) return
    let last = scroller.scrollTop
    const onScroll = (): void => {
      const top = scroller.scrollTop
      if (top <= 48) {
        setState('extended')
        last = top
        return
      }
      const delta = top - last
      if (Math.abs(delta) < 8) return
      setState(delta > 0 ? 'hidden' : 'icon')
      last = top
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => scroller.removeEventListener('scroll', onScroll)
  }, [anchor, enabled])
  return enabled ? state : 'extended'
}

/**
 * Hide-on-scroll for an extended FAB: hidden while the list scrolls down (the officer is reading), shown
 * again on any scroll up and at the top. Listens to the nearest scrolling ancestor. (Other registers use
 * it; the documents register uses `useFabOnScroll`.)
 */
export function useHiddenOnScrollDown(anchor: RefObject<HTMLElement | null>, enabled: boolean): boolean {
  return useFabOnScroll(anchor, enabled) === 'hidden'
}
