import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

// React.lazy keeps the shell on screen while the chunk loads (AppShell's Suspense shows the skeleton).
// eslint-disable-next-line react-refresh/only-export-components
const PlannerScreen = lazy(() => import('./PlannerScreen'))

// /planner/jobs/:jobId and /planner/jobs/new: on a phone the job is its own screen behind Back; on
// tablets it opens beside the calendar, where Back is not needed.
const job = { titleKey: 'planner:title', showBack: 'single-panel' } satisfies RouteHandle

export const routes: RouteObject[] = [
  { path: '/planner', handle: { titleKey: 'planner:title' } satisfies RouteHandle, Component: PlannerScreen },
  { path: '/planner/jobs/new', handle: job, Component: PlannerScreen },
  { path: '/planner/jobs/:jobId', handle: job, Component: PlannerScreen },
]
