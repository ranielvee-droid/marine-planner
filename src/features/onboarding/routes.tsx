import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

import { initOnboardingPreview } from './preview'

// Screenshot hook (preview.ts): read once as the route table loads, before the shell strips ?seed=demo.
if (typeof location !== 'undefined') initOnboardingPreview(location.search, import.meta.env.DEV)

// eslint-disable-next-line react-refresh/only-export-components
const OnboardingScreen = lazy(() => import('./OnboardingScreen'))

/**
 * Full page, outside the tab shell: `/onboarding` resumes at the saved step, `/onboarding/<step>`
 * opens a step already reached. The lock module's `/onboarding/pin` (inside the shell) is a static
 * path and outranks `/onboarding/:step`; onboarding itself opens the PIN flow in a sheet.
 */
export const routes: RouteObject[] = [
  {
    path: '/onboarding',
    handle: { titleKey: 'onboarding:title', hideTopBar: true } satisfies RouteHandle,
    Component: OnboardingScreen,
  },
  {
    path: '/onboarding/:step',
    handle: { titleKey: 'onboarding:title', hideTopBar: true } satisfies RouteHandle,
    Component: OnboardingScreen,
  },
]
