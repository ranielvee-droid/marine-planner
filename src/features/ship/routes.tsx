import type { RouteObject } from 'react-router'

import { FeaturePlaceholder } from '@/app/shell/FeaturePlaceholder'
import type { RouteHandle } from '@/app/shell/routeHandle'
import { Ship } from '@/design/icons'

/**
 * PLACEHOLDER (app shell). The ship module replaces this file; keep the export name `routes`.
 * Contract: docs/integration-notes/shell.md ("routes.tsx contract").
 */
export const routes: RouteObject[] = [
  {
    path: '/ship/*',
    handle: { titleKey: 'shell:titles.ship' } satisfies RouteHandle,
    element: <FeaturePlaceholder icon={Ship} areaKey="shell:titles.ship" />,
  },
]
