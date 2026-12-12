import { useEffect, useState } from 'react'
import { RouterProvider } from 'react-router'

import { toast } from '@/design/components/toastStore'
import { i18n } from '@/i18n'

import { BootGate } from './BootGate'
import { type BootResult, initialRedirect, isSeedRequested } from './boot'
import { ErrorBoundary } from './ErrorBoundary'
import { AppProviders } from './providers'
import { createAppRouter } from './router'

/** Applies the boot start route to the initial URL (once) and drops `?seed=demo` after use. */
function prepareInitialUrl(result: BootResult): void {
  if (typeof window === 'undefined') return
  const { pathname, search, hash } = window.location
  const redirect = initialRedirect(pathname, result.startRoute)
  let nextSearch = search
  if (isSeedRequested(search)) {
    const params = new URLSearchParams(search)
    params.delete('seed')
    const rest = params.toString()
    nextSearch = rest ? `?${rest}` : ''
  }
  if (redirect || nextSearch !== search) window.history.replaceState(window.history.state, '', `${redirect ?? pathname}${nextSearch}${hash}`)
}

function BootedApp({ result }: { result: BootResult }) {
  const [router] = useState(() => {
    prepareInitialUrl(result)
    return createAppRouter()
  })

  // Non-blocking notices from boot.
  useEffect(() => {
    if (result.bootErrors.some((issue) => issue.code === 'storage-fallback')) {
      toast({ message: i18n.t('shell:boot.storageFallback'), kind: 'info' })
    }
  }, [result])

  return (
    <AppProviders db={result.db} settings={result.settings} repos={result.repos}>
      <RouterProvider router={router} />
    </AppProviders>
  )
}

export function App() {
  return (
    <ErrorBoundary>
      <BootGate>{(result) => <BootedApp result={result} />}</BootGate>
    </ErrorBoundary>
  )
}
