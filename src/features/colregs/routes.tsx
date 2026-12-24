import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

// React.lazy keeps the shell on screen while the chunk loads (AppShell's Suspense shows the skeleton).
// eslint-disable-next-line react-refresh/only-export-components
const EncounterScreen = lazy(() => import('./EncounterScreen'))
// eslint-disable-next-line react-refresh/only-export-components
const FogScreen = lazy(() => import('./FogScreen'))
// eslint-disable-next-line react-refresh/only-export-components
const HubScreen = lazy(() => import('./HubScreen'))
// eslint-disable-next-line react-refresh/only-export-components
const LightsScreen = lazy(() => import('./LightsScreen'))
// eslint-disable-next-line react-refresh/only-export-components
const QuizScreen = lazy(() => import('./QuizScreen'))
// eslint-disable-next-line react-refresh/only-export-components
const RulesScreen = lazy(() => import('./RulesScreen'))
// eslint-disable-next-line react-refresh/only-export-components
const SoundsScreen = lazy(() => import('./SoundsScreen'))

const rules = { titleKey: 'colregs:rules.title', showBack: true } satisfies RouteHandle
const lights = { titleKey: 'colregs:lights.title', showBack: true } satisfies RouteHandle

export const routes: RouteObject[] = [
  { path: '/study/colregs', handle: { titleKey: 'colregs:title', showBack: true } satisfies RouteHandle, Component: HubScreen },
  { path: '/study/colregs/encounter', handle: { titleKey: 'colregs:encounter.title', showBack: true } satisfies RouteHandle, Component: EncounterScreen },
  { path: '/study/colregs/fog', handle: { titleKey: 'colregs:fog.title', showBack: true } satisfies RouteHandle, Component: FogScreen },
  { path: '/study/colregs/lights', handle: lights, Component: LightsScreen },
  { path: '/study/colregs/lights/:vessel', handle: lights, Component: LightsScreen },
  { path: '/study/colregs/quiz', handle: { titleKey: 'colregs:quiz.title', showBack: true } satisfies RouteHandle, Component: QuizScreen },
  { path: '/study/colregs/rules', handle: rules, Component: RulesScreen },
  { path: '/study/colregs/rules/:rule', handle: rules, Component: RulesScreen },
  { path: '/study/colregs/sounds', handle: { titleKey: 'colregs:sounds.title', showBack: true } satisfies RouteHandle, Component: SoundsScreen },
]
