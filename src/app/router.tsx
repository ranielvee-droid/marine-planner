import { createBrowserRouter, createHashRouter, Outlet, type RouteObject } from 'react-router'

import { routes as certificatesRoutes } from '@/features/certificates/routes'
import { routes as exportsRoutes } from '@/features/exports/routes'
import { routes as backupRoutes } from '@/features/backup/routes'
import { routes as colregsRoutes } from '@/features/colregs/routes'
import { routes as devRoutes } from '@/features/dev/routes'
import { routes as homeRoutes } from '@/features/home/routes'
import { routes as lockRoutes } from '@/features/lock/routes'
import { routes as meRoutes } from '@/features/me/routes'
import { routes as navigationRoutes } from '@/features/navigation/routes'
import { routes as onboardingRoutes } from '@/features/onboarding/routes'
import { routes as plannerRoutes } from '@/features/planner/routes'
import { routes as settingsRoutes } from '@/features/settings/routes'
import { routes as shipRoutes } from '@/features/ship/routes'
import { routes as studyRoutes } from '@/features/study/routes'

import { RouteErrorScreen } from './ErrorBoundary'
import { AppShell } from './shell/AppShell'
import { MeGate } from './shell/LockGate'
import { NotFound } from './shell/NotFound'
import { RootLayout } from './shell/RootLayout'
import { RouteFallback } from './shell/RouteFallback'
import type { RouteHandle } from './shell/routeHandle'

/**
 * The route tree (docs/integration-notes/shell.md):
 *   root (Back handler, app lock, toasts)
 *   ├─ shell (id 'shell': app bar + bottom nav / rail)
 *   │   └─ (error boundary keeps the chrome when a screen throws)
 *   │       ├─ /            home          ├─ /ship/*      ship
 *   │       ├─ /planner     planner       ├─ /me/*        me, certificates, exports (behind MeGate)
 *   │       ├─ /navigation  navigation    ├─ /settings/*  settings
 *   │       ├─ /study/*     exam study, COLREGs  ├─ /backup/*  backup
 *   │       └─ *            not found
 *   ├─ /onboarding/*  full page
 *   └─ /dev/kit       component gallery, full page
 */
export function buildRoutes(): RouteObject[] {
  return [
    {
      id: 'root',
      element: <RootLayout />,
      errorElement: <RouteErrorScreen />,
      HydrateFallback: RouteFallback,
      children: [
        {
          id: 'shell',
          element: <AppShell />,
          children: [
            {
              errorElement: <RouteErrorScreen />,
              children: [
                ...homeRoutes,
                ...plannerRoutes,
                ...navigationRoutes,
                ...shipRoutes,
                ...studyRoutes,
                ...colregsRoutes,
                {
                  element: (
                    <MeGate>
                      <Outlet />
                    </MeGate>
                  ),
                  children: [...meRoutes, ...certificatesRoutes, ...exportsRoutes],
                },
                ...settingsRoutes,
                ...backupRoutes,
                ...lockRoutes,
                { path: '*', element: <NotFound />, handle: { titleKey: 'shell:notFound.title', showBack: true } satisfies RouteHandle },
              ],
            },
          ],
        },
        ...onboardingRoutes,
        ...devRoutes,
      ],
    },
  ]
}

/** `file:` origins cannot use the History API for deep paths; Capacitor serves https://localhost. */
export function shouldUseHashRouting(protocol: string = typeof location === 'undefined' ? 'https:' : location.protocol): boolean {
  return protocol === 'file:'
}

export function createAppRouter(routes: RouteObject[] = buildRoutes()) {
  return shouldUseHashRouting() ? createHashRouter(routes) : createBrowserRouter(routes)
}

export type AppRouter = ReturnType<typeof createAppRouter>
