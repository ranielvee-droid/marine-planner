/**
 * Motion tokens for `motion/react` (DESIGN.md §9). CSS transitions use the matching
 * `--duration-*` / `--ease-*` custom properties; JS animation uses these numbers.
 *
 * Enter: 120 (state) / 180 (feedback) / 240 ms (panels), ease-out. Exit at two-thirds, ease-in.
 * No springs, no bounce. Reduced motion: everything becomes a 120 ms crossfade or a cut.
 * The theme switch never animates.
 */
import { useReducedMotion, type Transition, type Variants } from 'motion/react'

/** Seconds, as Motion expects. */
export const DURATIONS = {
  fast: 0.12,
  base: 0.18,
  slow: 0.24,
  exitFast: 0.08,
  exitBase: 0.12,
  exitSlow: 0.16,
  fade: 0.12,
} as const

/** Milliseconds, for timers and tests. */
export const DURATIONS_MS = {
  fast: 120,
  base: 180,
  slow: 240,
  exitFast: 80,
  exitBase: 120,
  exitSlow: 160,
  fade: 120,
} as const

export const EASINGS = {
  out: [0.16, 1, 0.3, 1] as [number, number, number, number],
  in: [0.7, 0, 0.84, 0] as [number, number, number, number],
  /** Things that move on screen (the shake, a panel resizing): craft rules A10. */
  inOut: [0.65, 0, 0.35, 1] as [number, number, number, number],
} as const

/** The same curves as CSS strings, for the Web Animations API (`element.animate`). */
export const EASINGS_CSS = {
  out: 'cubic-bezier(0.16, 1, 0.3, 1)',
  in: 'cubic-bezier(0.7, 0, 0.84, 0)',
  inOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
} as const

export const transitions = {
  fast: { duration: DURATIONS.fast, ease: EASINGS.out },
  base: { duration: DURATIONS.base, ease: EASINGS.out },
  slow: { duration: DURATIONS.slow, ease: EASINGS.out },
  fade: { duration: DURATIONS.fade, ease: 'linear' },
} satisfies Record<string, Transition>

export const fade: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: transitions.base },
  exit: { opacity: 0, transition: { duration: DURATIONS.exitBase, ease: EASINGS.in } },
}

/** Small rise for feedback surfaces (snackbar, inline notice). */
export const rise: Variants = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: transitions.base },
  exit: { opacity: 0, y: 8, transition: { duration: DURATIONS.exitBase, ease: EASINGS.in } },
}

/** Dialogs: a near-imperceptible scale with the fade. */
export const scaleIn: Variants = {
  initial: { opacity: 0, scale: 0.98 },
  animate: { opacity: 1, scale: 1, transition: transitions.slow },
  exit: { opacity: 0, scale: 0.98, transition: { duration: DURATIONS.exitSlow, ease: EASINGS.in } },
}

/** Bottom sheet (phone). */
export const sheetUp: Variants = {
  initial: { y: '100%' },
  animate: { y: 0, transition: transitions.slow },
  exit: { y: '100%', transition: { duration: DURATIONS.exitSlow, ease: EASINGS.in } },
}

/** Parent of a list whose rows arrive together; children use `listItem`. Short stagger, capped. */
export const listStagger: Variants = {
  initial: {},
  animate: { transition: { staggerChildren: 0.03, delayChildren: 0, staggerDirection: 1 } },
}

export const listItem: Variants = {
  initial: { opacity: 0, y: 4 },
  animate: { opacity: 1, y: 0, transition: transitions.fast },
}

/* ---------------------------------------------------------------------------------------------
   Rich tier only (tablets, motion allowed: see motionTier.ts). Phones never get these.
   --------------------------------------------------------------------------------------------- */

/**
 * Error shake (rich tier): at most 6 px either way over 240 ms, settling to 0. Paired with the error
 * haptic the caller already fires. `useShake()` plays it; PinPanel uses it for a wrong PIN.
 */
export const SHAKE_X_PX = [0, -6, 6, -4, 4, -2, 0] as const

/**
 * Centred sheets, dialogs and the select (rich tier): the panel grows out of its trigger. Modal sets
 * `transform-origin` to the trigger's centre, so the small scale reads as a morph from the control.
 * Never from scale 0: from 0.96 (craft rules A2). Rich-tier exits ease out too (A10).
 */
export const morphIn: Variants = {
  initial: { opacity: 0, scale: 0.96 },
  animate: { opacity: 1, scale: 1, transition: transitions.slow },
  exit: { opacity: 0, scale: 0.96, transition: { duration: DURATIONS.exitSlow, ease: EASINGS.out } },
}

/**
 * Toasts (rich tier): rise in with a slight scale; the outgoing toast recedes up and behind the new one
 * (it is popped out of the layout, so the two stack instead of pushing each other).
 */
export const toastStack: Variants = {
  initial: { opacity: 0, y: 16, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1, transition: transitions.slow },
  exit: { opacity: 0, y: -8, scale: 0.96, transition: { duration: DURATIONS.exitSlow, ease: EASINGS.out } },
}

/** The crossfade every variant collapses to under reduced motion. */
export const reducedFade: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: transitions.fade },
  exit: { opacity: 0, transition: transitions.fade },
}

/** Returns `variants`, or the 120 ms crossfade when the user asked for reduced motion. */
export function pickVariants(variants: Variants, reduced: boolean | null): Variants {
  return reduced ? reducedFade : variants
}

/** Hook form of `pickVariants`: `const v = useMotionVariants(sheetUp)`. */
export function useMotionVariants(variants: Variants): Variants {
  const reduced = useReducedMotion()
  return pickVariants(variants, reduced)
}

/** A transition that is a cut under reduced motion (for number ticks and layout moves). */
export function useMotionTransition(transition: Transition = transitions.base): Transition {
  const reduced = useReducedMotion()
  return reduced ? { duration: 0 } : transition
}

export { useReducedMotion }
