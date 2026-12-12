import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

// React.lazy keeps the shell on screen while the chunk loads (AppShell's Suspense shows the skeleton).
// eslint-disable-next-line react-refresh/only-export-components
const NavigationScreen = lazy(() => import('./NavigationScreen'))

export const routes: RouteObject[] = [
  {
    path: '/navigation',
    handle: { titleKey: 'navigation:title' } satisfies RouteHandle,
    Component: NavigationScreen,
  },
]
