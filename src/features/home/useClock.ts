import { useEffect, useState } from 'react'

const MS_PER_MINUTE = 60_000

/** Milliseconds until the next whole minute (at least 1 ms). */
export function msToNextMinute(nowMs: number): number {
  return MS_PER_MINUTE - (((nowMs % MS_PER_MINUTE) + MS_PER_MINUTE) % MS_PER_MINUTE) || MS_PER_MINUTE
}

/**
 * Current time in ms, updated on each minute boundary (the Dashboard shows hh:mm, so a per-second
 * tick only costs renders). Stops while the page is hidden (screen off, app in the background)
 * and catches up at once when it is shown again.
 */
export function useMinuteClock(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const schedule = (): void => {
      timer = setTimeout(() => {
        setNow(Date.now())
        schedule()
      }, msToNextMinute(Date.now()) + 50)
    }
    const stop = (): void => {
      if (timer === null) return
      clearTimeout(timer)
      timer = null
    }
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') {
        stop()
      } else if (timer === null) {
        setNow(Date.now())
        schedule()
      }
    }
    if (document.visibilityState !== 'hidden') schedule()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])
  return now
}
