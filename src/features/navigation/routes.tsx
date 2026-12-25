import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

// React.lazy keeps the shell on screen while the chunk loads (AppShell's Suspense shows the skeleton). Each
// tool loads the navigation core itself, lazily (`import('@/lib/astro')`), so it stays out of the entry chunk.
/* eslint-disable react-refresh/only-export-components */
const NavigationScreen = lazy(() => import('./NavigationScreen'))
const SightTool = lazy(() => import('./tools/SightTool'))
const FixTool = lazy(() => import('./tools/FixTool'))
const SunAzimuth = lazy(() => import('./tools/gyroScreens').then((m) => ({ default: m.SunAzimuthScreen })))
const Amplitude = lazy(() => import('./tools/gyroScreens').then((m) => ({ default: m.AmplitudeScreen })))
const BodyAzimuth = lazy(() => import('./tools/gyroScreens').then((m) => ({ default: m.BodyAzimuthScreen })))
const Almanac = lazy(() => import('./tools/AlmanacTool'))
const Log = lazy(() => import('./tools/LogScreen'))
const NavSettings = lazy(() => import('./tools/NavSettingsScreen'))
const SunMoon = lazy(() => import('./tools/SunMoonTool'))
const Noon = lazy(() => import('./tools/NoonTool'))
const Polaris = lazy(() => import('./tools/PolarisTool'))
const Stars = lazy(() => import('./tools/StarTool'))
const CpaPlot = lazy(() => import('./tools/CpaTool'))
const Squat = lazy(() => import('./tools/SquatTool'))
const Tide = lazy(() => import('./tools/TideTool'))
const Passage = lazy(() => import('./tools/PassageTool'))
/* eslint-enable react-refresh/only-export-components */

const tool = (titleKey: string): RouteHandle => ({ titleKey, showBack: true })

export const routes: RouteObject[] = [
  { path: '/navigation', handle: { titleKey: 'navigation:title' } satisfies RouteHandle, Component: NavigationScreen },
  { path: '/navigation/sight', handle: tool('navigation:titles.sight'), Component: SightTool },
  { path: '/navigation/fix', handle: tool('navigation:titles.fix'), Component: FixTool },
  { path: '/navigation/sun-azimuth', handle: tool('navigation:titles.sunAzimuth'), Component: SunAzimuth },
  { path: '/navigation/amplitude', handle: tool('navigation:titles.amplitude'), Component: Amplitude },
  { path: '/navigation/body-azimuth', handle: tool('navigation:titles.bodyAzimuth'), Component: BodyAzimuth },
  { path: '/navigation/almanac', handle: tool('navigation:titles.almanac'), Component: Almanac },
  { path: '/navigation/sun-moon', handle: tool('navigation:titles.sunMoon'), Component: SunMoon },
  { path: '/navigation/noon', handle: tool('navigation:titles.noon'), Component: Noon },
  { path: '/navigation/polaris', handle: tool('navigation:titles.polaris'), Component: Polaris },
  { path: '/navigation/stars', handle: tool('navigation:titles.stars'), Component: Stars },
  { path: '/navigation/cpa', handle: tool('navigation:titles.cpa'), Component: CpaPlot },
  { path: '/navigation/squat', handle: tool('navigation:titles.squat'), Component: Squat },
  { path: '/navigation/tide', handle: tool('navigation:titles.tide'), Component: Tide },
  { path: '/navigation/great-circle', handle: tool('navigation:titles.passage'), Component: Passage },
  { path: '/navigation/log', handle: tool('navigation:titles.log'), Component: Log },
  { path: '/navigation/log/:entryId', handle: tool('navigation:titles.log'), Component: Log },
  { path: '/navigation/settings', handle: tool('navigation:titles.settings'), Component: NavSettings },
]
