import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

// eslint-disable-next-line react-refresh/only-export-components
const ShipScreen = lazy(() => import('./ShipScreen'))

export const routes: RouteObject[] = [
  { path: '/ship', handle: { titleKey: 'ship:title' } satisfies RouteHandle, Component: ShipScreen },
  { path: '/ship/:shipId', handle: { titleKey: 'ship:title' } satisfies RouteHandle, Component: ShipScreen },
]
