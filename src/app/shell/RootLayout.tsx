import type { CSSProperties } from 'react'
import { Outlet, useMatches } from 'react-router'

import { ToastViewport } from '@/design/components'
import { useWindowClass } from '@/lib/layout'

import { BackHandler } from './BackHandler'
import { LockGate } from './LockGate'
import { useRouteHandle } from './routeHandle'

/** Snackbar offset above the phone bottom bar: 64 dp bar content + 16 dp gap (the viewport adds the inset). */
export const TOAST_OFFSET_ABOVE_NAV = '80px'
export const TOAST_OFFSET_DEFAULT = '16px'
/** With the phone Quick add FAB on screen: 64 bar + 16 gap + 56 FAB + 16 gap ("16 above the bottom bar or FAB"). */
export const TOAST_OFFSET_ABOVE_FAB = '152px'

export function toastOffsetFor(inShell: boolean, compact: boolean, fab: boolean): string {
  if (!inShell || !compact) return TOAST_OFFSET_DEFAULT
  return fab ? TOAST_OFFSET_ABOVE_FAB : TOAST_OFFSET_ABOVE_NAV
}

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
      <BackHandler />
      <LockGate>
        <Outlet />
      </LockGate>
      <ToastViewport />
    </div>
  )
}
