import { useEffect, useState, type ReactNode } from 'react'

import { DURATIONS_MS } from '../motion'
import { SKELETON_DELAY_MS, useDelayedFlag } from '../motionHooks'
import { useRichMotion } from '../motionTier'

export interface LoadingRevealProps {
  /** True while the data is not ready: the skeleton shows. */
  loading: boolean
  /** The sized skeleton (DESIGN.md loading state), rendered while `loading`. */
  skeleton: ReactNode
  /** The content, rendered once loaded. */
  children: ReactNode
  /**
   * The skeleton waits this long (default 150 ms, DESIGN.md loading state, craft rules F17): data that
   * is ready sooner appears at once, with no skeleton and no fade.
   */
  delayMs?: number
}

/**
 * Skeleton → content (DESIGN.md §7 loading state). Rich tier: when the skeleton was on screen, the
 * content fades in over 180 ms while the skeleton fades out on top of it (120 ms), a crossfade with no
 * shimmer and no added light. Content that is ready on the first render just shows (screens open
 * instantly). Every tier: the skeleton only appears after `delayMs`.
 */
export function LoadingReveal({ loading, skeleton, children, delayMs = SKELETON_DELAY_MS }: LoadingRevealProps) {
  const rich = useRichMotion()
  const skeletonShown = useDelayedFlag(loading, delayMs)
  const [prevLoading, setPrevLoading] = useState(loading)
  // `wrapped`: the content arrived after a skeleton (rich), so it renders inside the fading wrapper.
  const [wrapped, setWrapped] = useState(false)
  const [leaving, setLeaving] = useState(false)
  // Derived state: latch the skeleton → content edge during render, so the first content frame fades.
  const [sawSkeleton, setSawSkeleton] = useState(false)
  if (skeletonShown && !sawSkeleton) setSawSkeleton(true)
  if (prevLoading !== loading) {
    setPrevLoading(loading)
    setSawSkeleton(false)
    // Fade only when a skeleton was actually on screen.
    if (!loading && rich && sawSkeleton) {
      setWrapped(true)
      setLeaving(true)
    }
  }
  // The fading skeleton is decoration: a timer (not animationend) removes it.
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => setLeaving(false), DURATIONS_MS.exitBase + 40)
    return () => clearTimeout(timer)
  }, [leaving])

  if (loading) return skeletonShown ? <>{skeleton}</> : null
  if (!rich || !wrapped) return <>{children}</>
  return (
    <div className="relative" data-loading-reveal="">
      <div className="motion-reveal">{children}</div>
      {leaving ? (
        <div aria-hidden inert className="motion-fade-out pointer-events-none absolute inset-x-0 top-0 max-h-full overflow-hidden">
          {skeleton}
        </div>
      ) : null}
    </div>
  )
}
