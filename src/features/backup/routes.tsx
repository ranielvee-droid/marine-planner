import type { RouteObject } from 'react-router'

import { FeaturePlaceholder } from '@/app/shell/FeaturePlaceholder'
import type { RouteHandle } from '@/app/shell/routeHandle'
import { HardDrive } from '@/design/icons'

/**
 * PLACEHOLDER (app shell). The backup module replaces this file; keep the export name `routes`.
 * Contract: docs/integration-notes/shell.md ("routes.tsx contract").
 */
export const routes: RouteObject[] = [
  {
    path: '/backup/*',
    handle: { titleKey: 'shell:titles.backup', showBack: true } satisfies RouteHandle,
    element: <FeaturePlaceholder icon={HardDrive} areaKey="shell:titles.backup" />,
  },
]
