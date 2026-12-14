import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

import { routes as certRoutes } from './certs/routes'
import { routes as checkRoutes } from './checks/routes'

// eslint-disable-next-line react-refresh/only-export-components
const ShipScreen = lazy(() => import('./ShipScreen'))

// /ship/:shipId: Back (one panel only) returns to /ship, where the ships list is; with the list
// beside the detail on tablets, Back is not needed.
export const routes: RouteObject[] = [
  { path: '/ship', handle: { titleKey: 'ship:title' } satisfies RouteHandle, Component: ShipScreen },
  ...checkRoutes,
  ...certRoutes,
  { path: '/ship/:shipId', handle: { titleKey: 'ship:title', showBack: 'single-panel' } satisfies RouteHandle, Component: ShipScreen },
]
