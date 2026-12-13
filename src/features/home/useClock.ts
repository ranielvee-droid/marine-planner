import { useEffect, useState } from 'react'

/**
 * Current time in ms, ticking every `intervalMs` (default 1 s). Stops while the page is hidden
 * (screen off, app in the background) and catches up at once when it is shown again.
 */
export function useClock(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null
    const start = (): void => {
      if (timer !== null) return
      setNow(Date.now())
      timer = setInterval(() => setNow(Date.now()), intervalMs)
    }
    const stop = (): void => {
      if (timer === null) return
      clearInterval(timer)
      timer = null
    }
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') stop()
      else start()
    }
    if (document.visibilityState !== 'hidden') timer = setInterval(() => setNow(Date.now()), intervalMs)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [intervalMs])
  return now
}
