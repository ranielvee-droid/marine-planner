import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { reportError } from '@/data/platform/errorReporting'
import { Button, InlineNotice, Spinner } from '@/design/components'
import { Download, RotateCcw, TriangleAlert, ICON_SIZES, ICON_STROKE } from '@/design/icons'

import { AppMark } from './AppMark'
import { type BootResult, boot } from './boot'
import { buildErrorReport, exportErrorReport } from './errorLogExport'

/** No spinner during the first 300 ms: a fast boot shows only the mark (architecture §3). */
export const SPLASH_SPINNER_DELAY_MS = 300

type BootState = { kind: 'pending' } | { kind: 'ready'; result: BootResult } | { kind: 'failed'; error: unknown }

export interface BootGateProps {
  /** The boot sequence (injectable for tests). */
  run?: () => Promise<BootResult>
  children: (result: BootResult) => ReactNode
  spinnerDelayMs?: number
}

/** Runs `boot()` once (StrictMode-safe), showing the splash meanwhile and a designed error screen on failure. */
export function BootGate({ run = boot, children, spinnerDelayMs = SPLASH_SPINNER_DELAY_MS }: BootGateProps) {
  const [state, setState] = useState<BootState>({ kind: 'pending' })
  const [attempt, setAttempt] = useState(0)
  const started = useRef<{ attempt: number; promise: Promise<BootResult> } | null>(null)

  useEffect(() => {
    if (!started.current || started.current.attempt !== attempt) started.current = { attempt, promise: run() }
    let active = true
    started.current.promise.then(
      (result) => {
        if (active) setState({ kind: 'ready', result })
      },
      (error: unknown) => {
        reportError(error, { source: 'boot' })
        if (active) setState({ kind: 'failed', error })
      },
    )
    return () => {
      active = false
    }
  }, [run, attempt])

  const retry = useCallback(() => {
    setState({ kind: 'pending' })
    setAttempt((n) => n + 1)
  }, [])

  if (state.kind === 'ready') return <>{children(state.result)}</>
  if (state.kind === 'failed') return <BootErrorScreen error={state.error} onRetry={retry} />
  return <Splash spinnerDelayMs={spinnerDelayMs} />
}

export function Splash({ spinnerDelayMs = SPLASH_SPINNER_DELAY_MS }: { spinnerDelayMs?: number }) {
  const { t } = useTranslation()
  const [showSpinner, setShowSpinner] = useState(spinnerDelayMs <= 0)
  useEffect(() => {
    if (spinnerDelayMs <= 0) return
    const timer = setTimeout(() => setShowSpinner(true), spinnerDelayMs)
    return () => clearTimeout(timer)
  }, [spinnerDelayMs])
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-bg px-6 pt-safe pb-safe" aria-busy="true" data-testid="splash">
      <AppMark size={72} />
      <p className="text-title font-strong text-text">{t('app.name')}</p>
      <div className="flex min-h-12 items-center">{showSpinner ? <Spinner label={t('shell:boot.starting')} /> : null}</div>
    </div>
  )
}

export function BootErrorScreen({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation()
  const [exportState, setExportState] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle')
  const onExport = async (): Promise<void> => {
    setExportState('busy')
    try {
      await exportErrorReport(buildErrorReport(error))
      setExportState('done')
    } catch (err) {
      reportError(err, { source: 'boot.exportLog' })
      setExportState('failed')
    }
  }
  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4 pt-safe pb-safe">
      <div className="flex w-full max-w-md flex-col gap-4 py-10" role="alert">
        <TriangleAlert aria-hidden size={ICON_SIZES.xl} strokeWidth={ICON_STROKE} className="text-status-overdue-fg" />
        <h1 className="text-headline font-strong text-text">{t('shell:boot.errorTitle')}</h1>
        <p className="text-body text-text-muted">{t('shell:boot.errorBody')}</p>
        {exportState === 'done' ? <InlineNotice kind="success">{t('shell:boot.exported')}</InlineNotice> : null}
        {exportState === 'failed' ? <InlineNotice kind="error">{t('errors.generic')}</InlineNotice> : null}
        <div className="mt-2 flex flex-col gap-3">
          <Button variant="primary" size="lg" fullWidth leadingIcon={RotateCcw} onClick={onRetry}>
            {t('shell:boot.retry')}
          </Button>
          <Button variant="secondary" fullWidth leadingIcon={Download} loading={exportState === 'busy'} onClick={() => void onExport()}>
            {t('shell:boot.exportLog')}
          </Button>
        </div>
      </div>
    </main>
  )
}
