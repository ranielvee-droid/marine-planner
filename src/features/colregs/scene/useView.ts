import { useEffect, useRef, useState } from 'react'

import { useReducedMotion } from '@/design/motion'
import type { ShipState } from '@/domain/colregs/encounter'

/** Which part of the sea is drawn: the middle, in miles, and CSS px to a mile. */
export interface SeaView {
  x: number
  y: number
  scale: number
}

/** The view that holds both tracks, with room for the ships and their labels. */
export function fitTracks(tracks: readonly (readonly ShipState[])[], width: number, height: number, margin = 46, maxScale = 150): SeaView {
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const track of tracks) {
    for (const s of track) {
      x0 = Math.min(x0, s.x)
      x1 = Math.max(x1, s.x)
      y0 = Math.min(y0, s.y)
      y1 = Math.max(y1, s.y)
    }
  }
  if (!Number.isFinite(x0) || width === 0 || height === 0) return { x: 0, y: 0, scale: 40 }
  const scale = Math.min(maxScale, Math.max(1, width - margin * 2) / Math.max(0.5, x1 - x0), Math.max(1, height - margin * 2) / Math.max(0.5, y1 - y0))
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, scale }
}

const MS = 240

/**
 * `target`, reached over 240 ms when it changes; at once under reduced motion or when the box had no size yet. While
 * `hold` is true the view stays as it was, so that nothing slides away under a finger.
 */
export function useGlidingView(target: SeaView, ready: boolean, hold: boolean): SeaView {
  const reduced = useReducedMotion() === true
  const [shown, setShown] = useState<SeaView | null>(null)
  const [kept, setKept] = useState<SeaView | null>(null)
  if (hold && !kept) setKept(shown ?? target)
  if (!hold && kept) {
    setKept(null)
    setShown(kept)
  }
  const from = useRef<SeaView | null>(null)
  const { x, y, scale } = target
  useEffect(() => {
    if (!ready || hold) return
    const to = { x, y, scale }
    const start = from.current
    from.current = to
    let frame = 0
    if (!start || reduced) {
      frame = requestAnimationFrame(() => setShown(null))
      return () => cancelAnimationFrame(frame)
    }
    const begin = performance.now()
    const tick = (now: number): void => {
      const part = Math.min(1, (now - begin) / MS)
      const eased = 1 - (1 - part) ** 3
      const at = { x: start.x + (x - start.x) * eased, y: start.y + (y - start.y) * eased, scale: start.scale + (scale - start.scale) * eased }
      from.current = part < 1 ? at : to
      setShown(part < 1 ? at : null)
      if (part < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [x, y, scale, ready, reduced, hold])
  return kept ?? shown ?? target
}
