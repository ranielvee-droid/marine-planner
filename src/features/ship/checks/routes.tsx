import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

// eslint-disable-next-line react-refresh/only-export-components
const ChecklistsScreen = lazy(() => import('./ChecklistsScreen'))
// eslint-disable-next-line react-refresh/only-export-components
const RunScreen = lazy(() => import('./RunScreen'))
// eslint-disable-next-line react-refresh/only-export-components
const EditTemplateScreen = lazy(() => import('./EditTemplateScreen'))

const list = { titleKey: 'ship-checks:screen.title', showBack: true } satisfies RouteHandle

/**
 * Inspection checklists (Phase 3). Mounted by src/features/ship/routes.tsx before `/ship/:shipId`; the
 * static `records` segment outranks `:templateId`.
 */
export const routes: RouteObject[] = [
  { path: '/ship/checklists', handle: list, Component: ChecklistsScreen },
  { path: '/ship/checklists/records', handle: list, Component: ChecklistsScreen },
  { path: '/ship/checklists/records/:recordId', handle: list, Component: ChecklistsScreen },
  { path: '/ship/checklists/:templateId', handle: list, Component: ChecklistsScreen },
  { path: '/ship/checklists/:templateId/run', handle: { titleKey: 'ship-checks:run.title', showBack: true } satisfies RouteHandle, Component: RunScreen },
  { path: '/ship/checklists/:templateId/edit', handle: { titleKey: 'ship-checks:edit.screenTitle', showBack: true } satisfies RouteHandle, Component: EditTemplateScreen },
]
