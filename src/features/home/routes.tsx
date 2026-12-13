import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

// eslint-disable-next-line react-refresh/only-export-components
const DashboardScreen = lazy(() => import('./DashboardScreen'))

export const routes: RouteObject[] = [
  {
    index: true,
    handle: { titleKey: 'home:title' } satisfies RouteHandle,
    Component: DashboardScreen,
  },
]
