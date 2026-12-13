import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

import { EXPORTS_PATH } from './paths'

// The router mounts these routes inside the shell's MeGate, so the Me lock applies to them.
// eslint-disable-next-line react-refresh/only-export-components
const ExportsScreen = lazy(() => import('./ExportsScreen'))

export const routes: RouteObject[] = [{ path: EXPORTS_PATH, handle: { titleKey: 'exports:title', showBack: true } satisfies RouteHandle, Component: ExportsScreen }]
