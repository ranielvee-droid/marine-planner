import type { CSSProperties } from 'react'
import { Outlet, useMatches } from 'react-router'

import { NightRedFilter, ToastViewport } from '@/design/components'
import { useWindowClass } from '@/lib/layout'

import { BackHandler } from './BackHandler'
import { LockGate } from './LockGate'
import { useRouteHandle } from './routeHandle'
import { toastOffsetFor } from './toastOffset'

/**
 * Root of every route: Android Back, the app lock overlay, and the one toast viewport.
 * The shell (tabs) and full-page flows (onboarding, /dev/kit) render in the Outlet.
 */
export function RootLayout() {
  const windowClass = useWindowClass()
  const inShell = useMatches().some((match) => match.id === 'shell')
  const handle = useRouteHandle()
  const offset = toastOffsetFor(inShell, windowClass === 'compact', handle.fab === true)
  return (
    <div className="contents" style={{ '--toast-offset': offset } as CSSProperties}>
      {/* The red-only image filter `.night-media` references (Night rule 3). */}
      <NightRedFilter />
      <BackHandler />
      <LockGate>
        <Outlet />
      </LockGate>
      <ToastViewport />
    </div>
  )
}
