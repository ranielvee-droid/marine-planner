import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useMatches, useNavigate, useRouteError } from 'react-router'

import { reportError } from '@/data/platform/errorReporting'
import { Button } from '@/design/components'
import { House, ICON_SIZES, ICON_STROKE, RotateCcw, TriangleAlert } from '@/design/icons'

interface ErrorBoundaryProps {
  children: ReactNode
  /** Custom fallback; default is the designed crash screen. */
  fallback?: ReactNode
}

interface ErrorBoundaryState {
  error: unknown
  hasError: boolean
}

/** Catches render errors, writes them to the local error log and shows the crash screen. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null, hasError: false }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { error, hasError: true }
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    reportError(error, { source: 'react', componentStack: info.componentStack ?? undefined })
  }

  render(): ReactNode {
    if (this.state.hasError) return this.props.fallback ?? <CrashScreen />
    return this.props.children
  }
}

function reload(): void {
  window.location.reload()
}

/**
 * Crash screen. `onHome` is offered only where a router is available. Inside the shell the app
 * bar already holds the page's h1, so the route error screen passes `headingLevel={2}`.
 */
export function CrashScreen({ onHome, headingLevel = 1 }: { onHome?: () => void; headingLevel?: 1 | 2 }) {
  const { t } = useTranslation()
  const Heading = headingLevel === 1 ? 'h1' : 'h2'
  return (
    <div className="flex min-h-full flex-1 items-center justify-center bg-bg px-4 py-10" role="alert">
      <div className="flex w-full max-w-md flex-col gap-4">
        <TriangleAlert aria-hidden size={ICON_SIZES.xl} strokeWidth={ICON_STROKE} className="text-status-overdue-fg" />
        <Heading className="text-headline font-strong text-text">{t('shell:crash.title')}</Heading>
        <p className="text-body text-text-muted">{t('shell:crash.body')}</p>
        <div className="mt-2 flex flex-col gap-3">
          <Button variant="primary" size="lg" fullWidth leadingIcon={RotateCcw} onClick={reload}>
            {t('shell:crash.reload')}
          </Button>
          {onHome ? (
            <Button variant="secondary" fullWidth leadingIcon={House} onClick={onHome}>
              {t('shell:crash.home')}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

/** `errorElement` for routes: reports the route error once and shows the crash screen. */
export function RouteErrorScreen() {
  const error = useRouteError()
  const navigate = useNavigate()
  const inShell = useMatches().some((match) => match.id === 'shell')
  useEffect(() => {
    reportError(error, { source: 'router' })
  }, [error])
  return <CrashScreen headingLevel={inShell ? 2 : 1} onHome={() => void navigate('/', { replace: true })} />
}
