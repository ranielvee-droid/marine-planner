import type { RouteObject } from 'react-router'

import { OnboardingPlaceholder } from '@/app/shell/OnboardingPlaceholder'
import type { RouteHandle } from '@/app/shell/routeHandle'

/**
 * PLACEHOLDER (app shell). The onboarding module replaces this file; keep the export name `routes`.
 * Onboarding renders full page, outside the tab shell (no bottom navigation, no rail), so it
 * draws its own header and must include a theme control (one tap from every screen).
 * Boot sends the first launch here (no person row yet); on finish, navigate('/', { replace: true }).
 */
export const routes: RouteObject[] = [
  {
    path: '/onboarding/*',
    handle: { titleKey: 'shell:titles.onboarding' } satisfies RouteHandle,
    element: <OnboardingPlaceholder />,
  },
]
