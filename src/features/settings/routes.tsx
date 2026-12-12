import type { RouteObject } from 'react-router'

import { FeaturePlaceholder } from '@/app/shell/FeaturePlaceholder'
import type { RouteHandle } from '@/app/shell/routeHandle'
import { Settings } from '@/design/icons'

/**
 * PLACEHOLDER (app shell). The settings module replaces this file; keep the export name `routes`.
 * Contract: docs/integration-notes/shell.md ("routes.tsx contract").
 */
export const routes: RouteObject[] = [
  {
    path: '/settings/*',
    handle: { titleKey: 'shell:titles.settings', showBack: true } satisfies RouteHandle,
    element: <FeaturePlaceholder icon={Settings} areaKey="shell:titles.settings" />,
  },
]
