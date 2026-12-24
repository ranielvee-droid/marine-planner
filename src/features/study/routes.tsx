import { lazy } from 'react'
import type { RouteObject } from 'react-router'

import type { RouteHandle } from '@/app/shell/routeHandle'

// React.lazy keeps the shell on screen while the chunk loads (AppShell's Suspense shows the skeleton).
// eslint-disable-next-line react-refresh/only-export-components
const StudyScreen = lazy(() => import('./StudyScreen'))
// eslint-disable-next-line react-refresh/only-export-components
const SessionScreen = lazy(() => import('./SessionScreen'))
// eslint-disable-next-line react-refresh/only-export-components
const QuestionsScreen = lazy(() => import('./QuestionsScreen'))

// A place of its own in the sidebar; on a phone it opens from Home, behind Back.
const questions = { titleKey: 'study:questions.title', showBack: true } satisfies RouteHandle

export const routes: RouteObject[] = [
  { path: '/study', handle: { titleKey: 'study:title', showBack: 'compact' } satisfies RouteHandle, Component: StudyScreen },
  { path: '/study/session', handle: { titleKey: 'study:session.title', showBack: true } satisfies RouteHandle, Component: SessionScreen },
  { path: '/study/questions', handle: questions, Component: QuestionsScreen },
  { path: '/study/questions/new', handle: questions, Component: QuestionsScreen },
  { path: '/study/questions/:id', handle: questions, Component: QuestionsScreen },
  { path: '/study/questions/:id/edit', handle: questions, Component: QuestionsScreen },
]
