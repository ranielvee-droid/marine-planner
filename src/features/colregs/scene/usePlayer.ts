import { useCallback, useEffect, useState } from 'react'

import { useReducedMotion } from '@/design/motion'

export interface Player {
  /** Where the playback stands, in the units of `end`. */
  at: number
  playing: boolean
  ended: boolean
  /** From the start again when it had ended. */
  play: () => void
  pause: () => void
  /** Moves there and stops. */
  seek: (at: number) => void
}

export interface PlayerOptions {
  end: number
  /** Units a second. */
  rate: number
  /** Reduced motion: this many units at a time, once a second, in place of a smooth run. */
  step: number
}

/**
 * The clock of everything that plays in this module. It runs only after the officer starts it, stops at the end and
 * when the app goes to the background, and never loops.
 */
export function usePlayer({ end, rate, step }: PlayerOptions): Player {
  const reduced = useReducedMotion() === true
  const [at, setAt] = useState(0)
  const [on, setOn] = useState(false)
  const playing = on && at < end

  useEffect(() => {
    if (!playing) return
    const onHide = (): void => {
      if (document.visibilityState === 'hidden') setOn(false)
    }
    document.addEventListener('visibilitychange', onHide)
    if (reduced) {
      const timer = setInterval(() => setAt((t) => Math.min(end, Math.floor(t / step + 1e-6) * step + step)), 1000)
      return () => {
        clearInterval(timer)
        document.removeEventListener('visibilitychange', onHide)
      }
    }
    let frame = 0
    let last: number | null = null
    const tick = (now: number): void => {
      // A late frame moves on by at most a tenth of a second: a hitch never makes the ships jump.
      const seconds = last === null ? 0 : Math.min(0.1, (now - last) / 1000)
      last = now
      if (seconds > 0) setAt((t) => Math.min(end, t + seconds * rate))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [playing, end, rate, reduced, step])

  const play = useCallback(() => {
    setAt((t) => (t >= end ? 0 : t))
    setOn(true)
  }, [end])
  const pause = useCallback(() => setOn(false), [])
  const seek = useCallback((to: number) => {
    setOn(false)
    setAt(to)
  }, [])
  return { at: Math.min(at, end), playing, ended: at >= end, play, pause, seek }
}
