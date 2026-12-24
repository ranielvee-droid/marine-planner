import type { CSSProperties } from 'react'
import { Outlet, useMatches } from 'react-router'

import { ToastViewport } from '@/design/components'
import { useWindowClass } from '@/lib/layout'

import { BackHandler } from './BackHandler'
import { LockGate } from './LockGate'
import { resolveShowBack, useRouteHandle } from './routeHandle'
import { toastOffsetFor } from './toastOffset'

/**
 * Root of every route: Android Back, the app lock overlay, and the one toast viewport.
 * The shell (tabs) and full-page flows (onboarding, /dev/kit) render in the Outlet.
 */
export function RootLayout() {
  const windowClass = useWindowClass()
  const inShell = useMatches().some((match) => match.id === 'shell')
  const handle = useRouteHandle()
  const compact = windowClass === 'compact'
  const bar = inShell && compact && !resolveShowBack(handle.showBack, { compact, singlePanel: compact })
  const offset = toastOffsetFor(bar, handle.fab === true)
  return (
    <div className="contents" style={{ '--toast-offset': offset } as CSSProperties}>
      <BackHandler />
      <LockGate>
        <Outlet />
      </LockGate>
      <ToastViewport />
    </div>
  )
}
