/**
 * Rich-tier micro-interaction hooks (DESIGN.md §9 "Motion tiers"). Each one is a no-op on phones
 * (`data-motion="base"`) and under reduced motion, so a screen can call them unconditionally.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

import { haptics } from '@/data/platform/haptics'

import { DURATIONS_MS, EASINGS_CSS, SHAKE_X_PX } from './motion'
import { getMotionTier, useRichMotion } from './motionTier'

export interface Shake<T extends HTMLElement> {
  /** Attach to the element that shakes (the field, the PIN dots). */
  ref: RefObject<T | null>
  /** Plays the shake (rich tier only). Restarts if one is running; never blocks input. Returns whether it played. */
  shake: () => boolean
}

/**
 * Error shake: a horizontal 6 px shake over 240 ms (transform only, Web Animations API), for a wrong
 * PIN or a field that failed validation. Fire it next to the error haptic; the error text still says
 * what is wrong, so nothing depends on seeing the shake.
 *
 *   const { ref, shake } = useShake<HTMLDivElement>()
 *   if (!valid) { shake(); void haptics.error() }
 */
export function useShake<T extends HTMLElement = HTMLElement>(): Shake<T> {
  const ref = useRef<T | null>(null)
  const running = useRef<Animation | null>(null)
  const shake = useCallback(() => {
    const element = ref.current
    if (!element || getMotionTier() !== 'rich' || typeof element.animate !== 'function') return false
    running.current?.cancel()
    running.current = element.animate(
      SHAKE_X_PX.map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: DURATIONS_MS.slow, easing: EASINGS_CSS.inOut },
    )
    return true
  }, [])
  useEffect(
    () => () => {
      running.current?.cancel()
    },
    [],
  )
  return { ref, shake }
}

/** How long a success label ("Backed up", "Done") stays before the control reads as usual again. */
export const SUCCESS_FLASH_MS = 2000

/**
 * True for `ms` after `signal` changes to a new truthy value (rich tier only; always false on phones).
 * Drives the third step of a text state swap: "Back up now" → "Backing up…" → "Backed up".
 * Pass something that changes on each success: a counter, the result object.
 *
 *   const [saves, setSaves] = useState(0)          // setSaves((n) => n + 1) on success
 *   const flash = useSuccessFlash(saves)
 *   <Button success={flash} successLabel={t('saved')}>…</Button>
 */
export function useSuccessFlash(signal: unknown, ms: number = SUCCESS_FLASH_MS): boolean {
  const rich = useRichMotion()
  const [last, setLast] = useState(() => signal)
  const [edges, setEdges] = useState(0)
  const [ended, setEnded] = useState(0)
  if (!Object.is(signal, last)) {
    setLast(() => signal)
    if (signal) setEdges(edges + 1)
  }
  useEffect(() => {
    if (edges === 0) return
    const timer = setTimeout(() => setEnded(edges), ms)
    return () => clearTimeout(timer)
  }, [edges, ms])
  return rich && edges > 0 && ended !== edges
}

/**
 * Field validation shake: returns a ref; the element shakes (rich tier) with the error haptic when
 * `error` appears or changes to another message after mount. FieldFrame (TextField, SelectField, DateField…) and
 * Checkbox use it, so every form gets it. The error text with role="alert" still carries the meaning.
 */
export function useErrorShake<T extends HTMLElement = HTMLElement>(error: unknown): RefObject<T | null> {
  const { ref, shake } = useShake<T>()
  // A string compares by value; any other present error (a node, recreated each render) counts as one.
  const key = error === null || error === undefined || error === false || error === '' ? null : typeof error === 'string' ? error : '\u0000present'
  const last = useRef(key)
  useEffect(() => {
    if (key === last.current) return
    last.current = key
    // Haptics go with the motion (craft rules F8): the error buzz only when the shake actually plays,
    // so phones, which never shook a field, keep their behaviour.
    if (key !== null && shake()) void haptics.error()
  }, [key, shake])
  return ref
}

/** Doherty threshold (craft rules F17): a skeleton only after 150 ms, progress only after 1 s. */
export const SKELETON_DELAY_MS = 150
export const PROGRESS_DELAY_MS = 1000

/**
 * True once `active` has stayed true for `ms` (every tier: this is a UX rule, not motion). Fast work
 * never flashes a skeleton or a progress bar; the instant press / busy state covers the wait.
 *
 *   const showProgress = useDelayedFlag(busy, PROGRESS_DELAY_MS)
 */
export function useDelayedFlag(active: boolean, ms: number): boolean {
  const [elapsed, setElapsed] = useState(false)
  const [wasActive, setWasActive] = useState(active)
  if (wasActive !== active) {
    setWasActive(active)
    if (!active) setElapsed(false)
  }
  useEffect(() => {
    if (!active || ms <= 0) return
    const timer = setTimeout(() => setElapsed(true), ms)
    return () => clearTimeout(timer)
  }, [active, ms])
  return active && (elapsed || ms <= 0)
}
