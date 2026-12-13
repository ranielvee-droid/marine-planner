import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

import { captureBackupDemo } from './backupDemo'

// Screenshot hook (backupDemo.ts): `?backupDemo=1` is read once, as the route table loads.
if (typeof location !== 'undefined') captureBackupDemo(location.search, import.meta.env.DEV)

// eslint-disable-next-line react-refresh/only-export-components
const BackupScreen = lazy(() => import('./BackupScreen'))

export const routes: RouteObject[] = [{ path: '/backup', handle: { titleKey: 'backup:title', showBack: true } satisfies RouteHandle, Component: BackupScreen }]
