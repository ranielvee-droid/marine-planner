import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

// The router mounts these routes inside the shell's MeGate, so the Me lock applies to them.
// eslint-disable-next-line react-refresh/only-export-components
const MeScreen = lazy(() => import('./MeScreen'))

export const routes: RouteObject[] = [{ path: '/me', handle: { titleKey: 'me:title' } satisfies RouteHandle, Component: MeScreen }]
