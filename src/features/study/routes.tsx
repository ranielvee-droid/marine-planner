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
// eslint-disable-next-line react-refresh/only-export-components
const ExamScreen = lazy(() => import('./ExamScreen'))
// eslint-disable-next-line react-refresh/only-export-components
const ExamRunScreen = lazy(() => import('./ExamRunScreen'))
// eslint-disable-next-line react-refresh/only-export-components
const ExamResultScreen = lazy(() => import('./ExamResultScreen'))

// A place of its own in the sidebar; on a phone it opens from Home, behind Back.
const questions = { titleKey: 'study:questions.title', showBack: true } satisfies RouteHandle
const exam = { titleKey: 'study:exam.title', showBack: true } satisfies RouteHandle

export const routes: RouteObject[] = [
  { path: '/study', handle: { titleKey: 'study:title', showBack: 'compact' } satisfies RouteHandle, Component: StudyScreen },
  { path: '/study/session', handle: { titleKey: 'study:session.title', showBack: true } satisfies RouteHandle, Component: SessionScreen },
  { path: '/study/exam', handle: exam, Component: ExamScreen },
  { path: '/study/exam/run', handle: exam, Component: ExamRunScreen },
  { path: '/study/exam/:id', handle: { titleKey: 'study:exam.resultTitle', showBack: true } satisfies RouteHandle, Component: ExamResultScreen },
  { path: '/study/questions', handle: questions, Component: QuestionsScreen },
  { path: '/study/questions/new', handle: questions, Component: QuestionsScreen },
  { path: '/study/questions/:id', handle: questions, Component: QuestionsScreen },
  { path: '/study/questions/:id/edit', handle: questions, Component: QuestionsScreen },
]
