import { useCallback, useEffect, useRef, type PointerEvent } from 'react'

import { useReducedMotion } from '@/design/motion'

/** How long the ship goes on turning after a flick, at most. */
const GLIDE_MS = 420

/**
 * Turning with a finger: a drag across the box is half a turn, and a flick lets it run on a little. `onTurn` gets the
 * degrees to add. Vertical drags still scroll the page (`touch-pan-y`).
 */
export function useTurn(onTurn: (degrees: number) => void): { onPointerDown: (e: PointerEvent<HTMLElement>) => void; onPointerMove: (e: PointerEvent<HTMLElement>) => void; onPointerUp: (e: PointerEvent<HTMLElement>) => void; onPointerCancel: () => void } {
  const reduced = useReducedMotion() === true
  const drag = useRef<{ id: number; x: number; time: number; speed: number; width: number } | null>(null)
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const onPointerDown = useCallback((e: PointerEvent<HTMLElement>) => {
    cancelAnimationFrame(frame.current)
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { id: e.pointerId, x: e.clientX, time: e.timeStamp, speed: 0, width: e.currentTarget.getBoundingClientRect().width || 1 }
  }, [])
  const onPointerMove = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      const from = drag.current
      if (!from || from.id !== e.pointerId) return
      const degrees = ((e.clientX - from.x) / from.width) * 180
      if (degrees === 0) return
      const ms = Math.max(1, e.timeStamp - from.time)
      drag.current = { ...from, x: e.clientX, time: e.timeStamp, speed: from.speed * 0.4 + (degrees / ms) * 0.6 }
      onTurn(degrees)
    },
    [onTurn],
  )
  const onPointerUp = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      const from = drag.current
      drag.current = null
      if (!from || reduced || e.timeStamp - from.time > 60 || Math.abs(from.speed) < 0.03) return
      const speed = Math.max(-0.5, Math.min(0.5, from.speed))
      let last = performance.now()
      const start = last
      const glide = (now: number): void => {
        const left = 1 - (now - start) / GLIDE_MS
        if (left <= 0) return
        onTurn(speed * (now - last) * left * left)
        last = now
        frame.current = requestAnimationFrame(glide)
      }
      frame.current = requestAnimationFrame(glide)
    },
    [onTurn, reduced],
  )
  const onPointerCancel = useCallback(() => {
    drag.current = null
  }, [])
  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel }
}
