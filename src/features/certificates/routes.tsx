import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

// The router mounts these routes inside the shell's MeGate, so the Me lock covers numbers and scans.
// eslint-disable-next-line react-refresh/only-export-components
const RegisterScreen = lazy(() => import('./RegisterScreen'))
// eslint-disable-next-line react-refresh/only-export-components
const NextContractScreen = lazy(() => import('./NextContractScreen'))

const register = { titleKey: 'certificates:screen.title', showBack: true } satisfies RouteHandle

export const routes: RouteObject[] = [
  { path: '/me/certificates', handle: register, Component: RegisterScreen },
  { path: '/me/certificates/new', handle: register, Component: RegisterScreen },
  { path: '/me/certificates/next-contract', handle: { titleKey: 'certificates:screen.nextContractTitle', showBack: true } satisfies RouteHandle, Component: NextContractScreen },
  { path: '/me/certificates/:certId', handle: register, Component: RegisterScreen },
]
