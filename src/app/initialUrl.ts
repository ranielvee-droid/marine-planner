import { type BootResult, initialRedirect, isSeedRequested } from './boot'
import { shouldUseHashRouting } from './router'

/** Applies the boot start route to the initial URL (once) and drops `?seed=demo` after use. */
export function prepareInitialUrl(result: Pick<BootResult, 'startRoute'>, hashRouting: boolean = shouldUseHashRouting()): void {
  if (typeof window === 'undefined') return
  const { pathname, search, hash } = window.location
  let nextSearch = search
  if (isSeedRequested(search)) {
    const params = new URLSearchParams(search)
    params.delete('seed')
    const rest = params.toString()
    nextSearch = rest ? `?${rest}` : ''
  }
  if (hashRouting) {
    // file: origins route inside the hash ('#/onboarding'); the document path must stay as it is.
    const routePath = hash.replace(/^#/, '').split('?')[0] || '/'
    const redirect = initialRedirect(routePath, result.startRoute)
    const nextHash = redirect ? `#${redirect}` : hash
    if (nextHash !== hash || nextSearch !== search) window.history.replaceState(window.history.state, '', `${pathname}${nextSearch}${nextHash}`)
    return
  }
  const redirect = initialRedirect(pathname, result.startRoute)
  if (redirect || nextSearch !== search) window.history.replaceState(window.history.state, '', `${redirect ?? pathname}${nextSearch}${hash}`)
}
