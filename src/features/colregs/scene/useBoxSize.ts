import { useLayoutEffect, useRef, useState, type RefObject } from 'react'

/** The size of an element in CSS px, kept current. (0, 0) until it is laid out. */
export function useBoxSize<T extends Element>(): [RefObject<T | null>, { width: number; height: number }] {
  const ref = useRef<T | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const read = (): void => {
      const { width, height } = node.getBoundingClientRect()
      setSize((prev) => (Math.abs(prev.width - width) < 0.5 && Math.abs(prev.height - height) < 0.5 ? prev : { width, height }))
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return [ref, size]
}
