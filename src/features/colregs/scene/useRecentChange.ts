import { useEffect, useState } from 'react'

/** True for `ms` after `value` changed; never on the first render. For what may only happen right after a change. */
export function useRecentChange(value: unknown, ms: number): boolean {
  const [last, setLast] = useState(value)
  const [recent, setRecent] = useState(false)
  if (!Object.is(last, value)) {
    setLast(value)
    setRecent(true)
  }
  useEffect(() => {
    if (!recent) return
    const timer = setTimeout(() => setRecent(false), ms)
    return () => clearTimeout(timer)
  }, [recent, value, ms])
  return recent
}
