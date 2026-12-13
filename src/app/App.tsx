import { useEffect, useState } from 'react'
import { RouterProvider } from 'react-router'

import { toast } from '@/design/components/toastStore'
import { i18n } from '@/i18n'

import { BootGate } from './BootGate'
import type { BootResult } from './boot'
import { ErrorBoundary } from './ErrorBoundary'
import { AppProviders, connectNavigator } from './providers'
import { prepareInitialUrl } from './initialUrl'
import { createAppRouter } from './router'

/** Boot notices are shown once per boot result (StrictMode runs effects twice in development). */
const noticesShown = new WeakSet<BootResult>()

function BootedApp({ result }: { result: BootResult }) {
  const [router] = useState(() => {
    prepareInitialUrl(result)
    return createAppRouter()
  })

  // Notification taps (and other non-React callers) navigate through the router once it exists.
  useEffect(() => connectNavigator((path) => void router.navigate(path)), [router])

  // Non-blocking notices from boot.
  useEffect(() => {
    if (noticesShown.has(result)) return
    noticesShown.add(result)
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
