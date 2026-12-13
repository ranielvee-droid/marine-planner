import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'
import { lockStore } from '@/data/security'

import { devLockScopes } from './devLock'

// Screenshot hook (devLock.ts): lock the scopes named by `?lock=` once, as the route table loads.
if (typeof location !== 'undefined') {
  const scopes = devLockScopes(location.search, import.meta.env.DEV)
  if (scopes.length > 0) lockStore.getState().lockAll(scopes)
}

// eslint-disable-next-line react-refresh/only-export-components
const SetPinScreen = lazy(() => import('./SetPinScreen'))

/**
 * The lock itself is an overlay (LockGate / MeGate render LockScreen), not a route.
 * `/onboarding/pin` (set a PIN, then app lock on) lives here, inside the shell. Security settings
 * are the settings module's `/settings/security` child, which renders SecuritySettingsSection.
 */
export const routes: RouteObject[] = [
  {
    path: '/onboarding/pin',
    handle: { titleKey: 'lock:setPin.title', showBack: true } satisfies RouteHandle,
    Component: SetPinScreen,
  },
]
