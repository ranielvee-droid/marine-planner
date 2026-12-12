import type { RouteObject } from 'react-router'

import { FeaturePlaceholder } from '@/app/shell/FeaturePlaceholder'
import type { RouteHandle } from '@/app/shell/routeHandle'
import { UserRound } from '@/design/icons'

/**
 * PLACEHOLDER (app shell). The me module replaces this file; keep the export name `routes`.
 * Contract: docs/integration-notes/shell.md ("routes.tsx contract").
 */
export const routes: RouteObject[] = [
  {
    path: '/me/*',
    handle: { titleKey: 'shell:titles.me' } satisfies RouteHandle,
    element: <FeaturePlaceholder icon={UserRound} areaKey="shell:titles.me" />,
  },
]
