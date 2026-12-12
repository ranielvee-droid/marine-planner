import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

// React.lazy keeps the shell on screen while the chunk loads (AppShell's Suspense shows the skeleton).
// eslint-disable-next-line react-refresh/only-export-components
const PlannerScreen = lazy(() => import('./PlannerScreen'))

export const routes: RouteObject[] = [
  {
    path: '/planner',
    handle: { titleKey: 'planner:title' } satisfies RouteHandle,
    Component: PlannerScreen,
  },
]
