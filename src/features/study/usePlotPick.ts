import { useState, type HTMLAttributes, type KeyboardEvent, type PointerEvent } from 'react'

/**
 * Reading one column of a chart: point at it, tap it, or use the arrow keys. `picked` is its index, null for the
 * whole; a mouse that leaves the plot and Escape go back to the whole.
 */
export function usePlotPick(count: number): { picked: number | null; plotProps: HTMLAttributes<HTMLDivElement> } {
  const [picked, setPicked] = useState<number | null>(null)
  const pick = (event: PointerEvent<HTMLDivElement>): void => {
    const box = event.currentTarget.getBoundingClientRect()
    if (box.width === 0) return
    setPicked(Math.max(0, Math.min(count - 1, Math.floor(((event.clientX - box.left) / box.width) * count))))
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const last = count - 1
    const step = { ArrowLeft: Math.max(0, (picked ?? last + 1) - 1), ArrowRight: Math.min(last, (picked ?? last - 1) + 1), Home: 0, End: last }[event.key]
    if (event.key === 'Escape') setPicked(null)
    if (step === undefined) return
    event.preventDefault()
    setPicked(step)
  }
  return {
    picked: picked !== null && picked < count ? picked : null,
    plotProps: {
      tabIndex: 0,
      onPointerDown: pick,
      onPointerMove: (e) => (e.pointerType === 'mouse' ? pick(e) : undefined),
      onPointerLeave: (e) => (e.pointerType === 'mouse' ? setPicked(null) : undefined),
      onKeyDown,
    },
  }
}
