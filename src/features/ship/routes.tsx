import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

import { routes as certRoutes } from './certs/routes'
import { routes as checkRoutes } from './checks/routes'

// eslint-disable-next-line react-refresh/only-export-components
const ShipScreen = lazy(() => import('./ShipScreen'))
// eslint-disable-next-line react-refresh/only-export-components
const EquipmentScreen = lazy(() => import('./equipment/EquipmentScreen'))
// eslint-disable-next-line react-refresh/only-export-components
const DefectsScreen = lazy(() => import('./defects/DefectsScreen'))
// eslint-disable-next-line react-refresh/only-export-components
const ReportsScreen = lazy(() => import('./reports/ReportsScreen'))

const equipment = { titleKey: 'ship-equipment:list.title', showBack: true } satisfies RouteHandle
const defects = { titleKey: 'ship-equipment:defects.title', showBack: true } satisfies RouteHandle

// The register's routes come before /ship/:shipId so "equipment", "defects" and "reports" are never read
// as a ship id. /ship/:shipId: Back (one panel only) returns to /ship, where the ships list is; with the
// list beside the detail on tablets, Back is not needed.
export const routes: RouteObject[] = [
  { path: '/ship', handle: { titleKey: 'ship:title' } satisfies RouteHandle, Component: ShipScreen },
  { path: '/ship/equipment', handle: equipment, Component: EquipmentScreen },
  { path: '/ship/equipment/new', handle: equipment, Component: EquipmentScreen },
  { path: '/ship/equipment/:itemId', handle: equipment, Component: EquipmentScreen },
  { path: '/ship/defects', handle: defects, Component: DefectsScreen },
  { path: '/ship/defects/new', handle: defects, Component: DefectsScreen },
  { path: '/ship/defects/:defectId', handle: defects, Component: DefectsScreen },
  { path: '/ship/reports', handle: { titleKey: 'ship-equipment:reports.title', showBack: true } satisfies RouteHandle, Component: ReportsScreen },
  ...checkRoutes,
  ...certRoutes,
  { path: '/ship/:shipId', handle: { titleKey: 'ship:title', showBack: 'single-panel' } satisfies RouteHandle, Component: ShipScreen },
]
