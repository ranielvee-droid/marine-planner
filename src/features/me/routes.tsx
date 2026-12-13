import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

// The router mounts these routes inside the shell's MeGate, so the Me lock applies to them.
// /me is a layout route: on tablets the sections list stays beside the section (PanelLayout), on
// phones each child is its own screen with Back. /me/certificates/* belongs to the certificates
// feature and is matched by its own routes (no child here catches it).
/* eslint-disable react-refresh/only-export-components */
const MeLayout = lazy(() => import('./MeLayout'))
const MeScreen = lazy(() => import('./MeScreen'))
const ProfileScreen = lazy(() => import('./ProfileScreen'))
const NextOfKinScreen = lazy(() => import('./NextOfKinScreen'))
const EmployersScreen = lazy(() => import('./EmployersScreen'))
const BankScreen = lazy(() => import('./BankScreen'))
const SeaServiceScreen = lazy(() => import('./SeaServiceScreen'))
const ContractScreen = lazy(() => import('./ContractScreen'))
/* eslint-enable react-refresh/only-export-components */

const sub = (titleKey: string): RouteHandle => ({ titleKey, showBack: 'single-panel' })

export const routes: RouteObject[] = [
  {
    path: '/me',
    handle: { titleKey: 'me:title' } satisfies RouteHandle,
    Component: MeLayout,
    children: [
      { index: true, Component: MeScreen },
      { path: 'profile', handle: sub('me:profile.title'), Component: ProfileScreen },
      { path: 'next-of-kin', handle: sub('me:nextOfKin.title'), Component: NextOfKinScreen },
      { path: 'employers', handle: sub('me:employers.title'), Component: EmployersScreen },
      { path: 'bank', handle: sub('me:bank.title'), Component: BankScreen },
      { path: 'sea-service', handle: sub('me:service.title'), Component: SeaServiceScreen },
      { path: 'contract', handle: sub('me:contract.title'), Component: ContractScreen },
      { path: 'home-leave', handle: sub('me:contract.title'), Component: ContractScreen },
    ],
  },
]
