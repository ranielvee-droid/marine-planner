import type { RouteObject } from 'react-router'

import type { Database } from '@/data/db/Database'
import type { Settings } from '@/domain/settings'
import { renderWithProviders } from '@/test/utils'

import BankScreen from '../BankScreen'
import ContractScreen from '../ContractScreen'
import EmployersScreen from '../EmployersScreen'
import MeLayout from '../MeLayout'
import MeScreen from '../MeScreen'
import NextOfKinScreen from '../NextOfKinScreen'
import ProfileScreen from '../ProfileScreen'
import SeaServiceScreen from '../SeaServiceScreen'

/** The Me route tree with eager components (the app lazy-loads them), autosave without debounce. */
export function meTestRoutes(): RouteObject[] {
  return [
    {
      path: '/me',
      element: <MeLayout autosaveDelay={0} />,
      children: [
        { index: true, element: <MeScreen /> },
        { path: 'profile', element: <ProfileScreen /> },
        { path: 'next-of-kin', element: <NextOfKinScreen /> },
        { path: 'employers', element: <EmployersScreen /> },
        { path: 'bank', element: <BankScreen /> },
        { path: 'sea-service', element: <SeaServiceScreen /> },
        { path: 'contract', element: <ContractScreen /> },
      ],
    },
  ]
}

export function renderMe(db: Database, route: string, settings?: Settings) {
  return renderWithProviders(<div data-testid="elsewhere" />, { db, route, routes: meTestRoutes(), settings })
}
