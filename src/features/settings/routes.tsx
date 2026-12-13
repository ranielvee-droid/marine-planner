import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

import { NoOutlet } from './NoOutlet'
import { INLINE_SECTIONS } from './sections'

// eslint-disable-next-line react-refresh/only-export-components
const SettingsScreen = lazy(() => import('./SettingsScreen'))

/**
 * `/settings` (hub) with one child per section, so each gets its own app-bar title while the
 * screen (and the hub list's scroll on tablets) stays mounted. The children render nothing:
 * SettingsScreen reads the section from the path.
 * `/settings/security` is declared only here (the lock module no longer declares it), so the
 * Settings layout (hub beside the section on tablets) applies to it too.
 */
export const routes: RouteObject[] = [
  {
    path: '/settings',
    handle: { titleKey: 'settings:title', showBack: true } satisfies RouteHandle,
    Component: SettingsScreen,
    children: [
      { index: true, Component: NoOutlet },
      ...INLINE_SECTIONS.map(
        (section): RouteObject => ({
          path: section,
          Component: NoOutlet,
          handle: { titleKey: section === 'security' ? 'lock:settings.title' : `settings:sections.${section}.title` } satisfies RouteHandle,
        }),
      ),
    ],
  },
]
