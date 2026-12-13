/**
 * The motion tier (DESIGN.md §9 "Motion tiers"): one source of truth for whether the tablet-only
 * micro-interactions run.
 *
 * - `rich`: a tablet, i.e. a device whose shorter screen side is at least 600 dp (Android's sw600dp,
 *   so a phone turned to landscape is still a phone), and the user has not asked for reduced motion.
 * - `base`: everything else. Phones keep the quiet motion they always had.
 *
 * `installMotionTier()` runs once at boot (main.tsx): it writes `data-motion="rich" | "base"` on
 * <html>, so CSS can scope rich rules under `html[data-motion="rich"]`, and re-evaluates on resize,
 * orientation change and a change of the reduced-motion preference. Components read the same value
 * with `useMotionTier()` / `useRichMotion()`.
 */
import { useState, useSyncExternalStore } from 'react'

export type MotionTier = 'rich' | 'base'

/** Shorter screen side, in dp (CSS px), from which a device counts as a tablet (Android sw600dp). */
export const TABLET_MIN_SHORT_SIDE_DP = 600

/** The attribute on <html> that CSS scopes the rich rules under. */
export const MOTION_ATTR = 'data-motion'

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

export interface MotionTierInput {
  /** `screen.width` in CSS px (= dp in the Android WebView). */
  screenWidth: number
  /** `screen.height` in CSS px. */
  screenHeight: number
  /** `prefers-reduced-motion: reduce` (Android "Remove animations"). */
  reducedMotion: boolean
}

/** The rule itself: rich only on a sw600dp device with motion allowed. Pure, for tests. */
export function motionTierFor({ screenWidth, screenHeight, reducedMotion }: MotionTierInput): MotionTier {
  if (reducedMotion) return 'base'
  if (!Number.isFinite(screenWidth) || !Number.isFinite(screenHeight)) return 'base'
  return Math.min(screenWidth, screenHeight) >= TABLET_MIN_SHORT_SIDE_DP ? 'rich' : 'base'
}

type TierWindow = Pick<Window, 'screen' | 'matchMedia'>

function prefersReducedMotion(win: TierWindow): boolean {
  try {
    return typeof win.matchMedia === 'function' && win.matchMedia(REDUCED_MOTION_QUERY).matches
  } catch {
    return false
  }
}

/** Reads the tier from a window (the screen, not the viewport: split screen on a tablet stays rich). */
export function readMotionTier(win: TierWindow | undefined = typeof window === 'undefined' ? undefined : window): MotionTier {
  if (!win?.screen) return 'base'
  return motionTierFor({ screenWidth: win.screen.width, screenHeight: win.screen.height, reducedMotion: prefersReducedMotion(win) })
}

let current: MotionTier | null = null
const listeners = new Set<() => void>()

/** The current tier (computed on first use when `installMotionTier` has not run, e.g. in tests). */
export function getMotionTier(): MotionTier {
  if (current === null) current = readMotionTier()
  return current
}

function publish(next: MotionTier, root: HTMLElement | null): void {
  root?.setAttribute(MOTION_ATTR, next)
  if (next === current) return
  current = next
  for (const listener of listeners) listener()
}

/** Re-reads the tier and notifies subscribers when it changed (also called by the installed listeners). */
export function refreshMotionTier(win?: TierWindow, root: HTMLElement | null = typeof document === 'undefined' ? null : document.documentElement): MotionTier {
  publish(readMotionTier(win), root)
  return getMotionTier()
}

let uninstall: (() => void) | null = null

/**
 * Writes `data-motion` on <html> and keeps it current (resize, orientation change, reduced-motion
 * change). Idempotent; returns a function that removes the listeners (tests).
 */
export function installMotionTier(win: (TierWindow & Pick<Window, 'addEventListener' | 'removeEventListener'>) | undefined = typeof window === 'undefined' ? undefined : window, root: HTMLElement | null = typeof document === 'undefined' ? null : document.documentElement): () => void {
  if (uninstall) return uninstall
  if (!win) return () => undefined
  const update = (): void => {
    publish(readMotionTier(win), root)
  }
  update()
  win.addEventListener('resize', update)
  win.addEventListener('orientationchange', update)
  const orientation = win.screen?.orientation
  orientation?.addEventListener?.('change', update)
  let query: MediaQueryList | null = null
  try {
    query = typeof win.matchMedia === 'function' ? win.matchMedia(REDUCED_MOTION_QUERY) : null
  } catch {
    query = null
  }
  query?.addEventListener?.('change', update)
  uninstall = () => {
    win.removeEventListener('resize', update)
    win.removeEventListener('orientationchange', update)
    orientation?.removeEventListener?.('change', update)
    query?.removeEventListener?.('change', update)
    uninstall = null
  }
  return uninstall
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const serverTier = (): MotionTier => 'base'

/** `'rich'` on a tablet with motion allowed, else `'base'`. Re-renders when the tier changes. */
export function useMotionTier(): MotionTier {
  return useSyncExternalStore(subscribe, getMotionTier, serverTier)
}

/** `useMotionTier() === 'rich'`. */
export function useRichMotion(): boolean {
  return useMotionTier() === 'rich'
}

/**
 * True once `value` has differed from its value at mount. Micro-interactions play on a change of
 * state, never when a screen first renders ("screens open instantly"), so components gate their
 * animation class on this. Derived state during render: no effect, no extra frame.
 */
export function useChangedSinceMount(value: unknown): boolean {
  const [initial] = useState(() => value)
  const [changed, setChanged] = useState(false)
  if (!changed && !Object.is(value, initial)) setChanged(true)
  return changed
}

/**
 * Counts changes of `value` after mount (0 until the first change). Use it as a React `key` to replay
 * a CSS entrance on every change: `<span key={tick} className={tick ? 'motion-text-in' : undefined}>`.
 */
export function useChangeCount(value: unknown): number {
  const [last, setLast] = useState(() => value)
  const [count, setCount] = useState(0)
  if (!Object.is(value, last)) {
    setLast(() => value)
    setCount(count + 1)
  }
  return count
}
