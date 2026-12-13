/**
 * Screenshot / review hook: `?preview=1` opens onboarding even when this device already has a
 * profile, lets every step be opened directly, and makes Finish write nothing.
 *
 * Honoured in dev builds, and in any build only together with the shell's demo mode `?seed=demo`
 * (how `scripts/screenshots.mjs` drives `vite preview`). Read once when the route table loads,
 * because the shell strips `?seed=demo` from the URL after boot. The Android app never receives
 * a query string, so the hook cannot change a real setup.
 */
export function isOnboardingPreview(search: string, isDev: boolean): boolean {
  let params: URLSearchParams
  try {
    params = new URLSearchParams(search)
  } catch {
    return false
  }
  if (params.get('preview') !== '1') return false
  return isDev || params.get('seed') === 'demo'
}

let preview = false

/** Called once from routes.tsx with `location.search`. */
export function initOnboardingPreview(search: string, isDev: boolean): void {
  preview = isOnboardingPreview(search, isDev)
}

export function onboardingPreviewActive(): boolean {
  return preview
}

/** Tests only. */
export function setOnboardingPreviewForTests(value: boolean): void {
  preview = value
}
