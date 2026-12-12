import type { RouteObject } from 'react-router'

import { FeaturePlaceholder } from '@/app/shell/FeaturePlaceholder'
import type { RouteHandle } from '@/app/shell/routeHandle'
import { House } from '@/design/icons'

/**
 * PLACEHOLDER (app shell). The home module replaces this file; keep the export name `routes`.
 * Contract: docs/integration-notes/shell.md ("routes.tsx contract").
 */
export const routes: RouteObject[] = [
  {
    index: true,
    handle: { titleKey: 'shell:titles.home' } satisfies RouteHandle,
    element: <FeaturePlaceholder icon={House} areaKey="shell:titles.home" showHome={false} />,
  },
]
