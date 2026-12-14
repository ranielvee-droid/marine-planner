import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

// eslint-disable-next-line react-refresh/only-export-components
const ShipCertificatesScreen = lazy(() => import('./ShipCertificatesScreen'))

const handle = { titleKey: 'ship-checks:certs.title', showBack: true } satisfies RouteHandle

/** Ship certificates (Phase 3). Mounted by src/features/ship/routes.tsx before `/ship/:shipId`. */
export const routes: RouteObject[] = [
  { path: '/ship/certificates', handle, Component: ShipCertificatesScreen },
  { path: '/ship/certificates/new', handle, Component: ShipCertificatesScreen },
  { path: '/ship/certificates/:id', handle, Component: ShipCertificatesScreen },
]
