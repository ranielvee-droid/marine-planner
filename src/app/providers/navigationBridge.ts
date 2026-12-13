/**
 * Lets code outside the React tree (boot listeners, such as a tapped notification) ask the router to
 * open a path. The router is created after boot (`App.tsx`), so a request made before it is
 * connected is kept (the newest one) and carried out as soon as `connectNavigator` is called.
 */
export type Navigator = (path: string) => void

let navigator: Navigator | null = null
let pending: string | null = null

/** Connects the router (`(path) => void router.navigate(path)`); returns the disconnect function. */
export function connectNavigator(navigate: Navigator): () => void {
  navigator = navigate
  if (pending !== null) {
    const path = pending
    pending = null
    navigate(path)
  }
  return () => {
    if (navigator === navigate) navigator = null
  }
}

/** Opens `path` now, or once the router is connected. */
export function requestNavigation(path: string): void {
  if (navigator) navigator(path)
  else pending = path
}

/** Tests: forget the navigator and any pending request. */
export function resetNavigationBridge(): void {
  navigator = null
  pending = null
}

/** Tests: the request waiting for a navigator, if any. */
export function pendingNavigation(): string | null {
  return pending
}
