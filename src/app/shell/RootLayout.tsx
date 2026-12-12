import type { CSSProperties } from 'react'
import { Outlet, useMatches } from 'react-router'

import { ToastViewport } from '@/design/components'
import { useWindowClass } from '@/lib/layout'

import { BackHandler } from './BackHandler'
import { LockGate } from './LockGate'

/** Snackbar offset above the phone bottom bar: 64 dp bar content + 16 dp gap (the viewport adds the inset). */
export const TOAST_OFFSET_ABOVE_NAV = '80px'
export const TOAST_OFFSET_DEFAULT = '16px'

/**
 * Root of every route: Android Back, the app lock overlay, and the one toast viewport.
 * The shell (tabs) and full-page flows (onboarding, /dev/kit) render in the Outlet.
 */
export function RootLayout() {
  const windowClass = useWindowClass()
  const inShell = useMatches().some((match) => match.id === 'shell')
  const offset = inShell && windowClass === 'compact' ? TOAST_OFFSET_ABOVE_NAV : TOAST_OFFSET_DEFAULT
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
