import { useCallback, useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb, useSettings } from '@/app/providers'
import { appVersion, platform } from '@/data/platform/capacitor'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { clearErrorLog, listErrorLog } from '@/data/repositories'
import { Button, Dialog, EmptyState, InlineNotice, ListGroup, Skeleton, StatusChip, toast, type StatusKind } from '@/design/components'
import { ChevronDown, CircleCheck, Copy, ICON_SIZES, ICON_STROKE, RotateCcw, Trash2 } from '@/design/icons'
import type { ErrorLevel, ErrorLogEntry } from '@/domain/types'
import { nowIso } from '@/domain/ids'
import { formatDateTime } from '@/features/backup/backupModel'
import { cn } from '@/design/cn'
import { formatNumeral } from '@/lib/format'

import { copyText, formatErrorLogText } from '../errorLogText'
import { SectionFrame } from '../SectionFrame'

/** Entries read for the screen (the table keeps at most 500). */
export const ERROR_LOG_VIEW_LIMIT = 500

const LEVEL_KIND: Record<ErrorLevel, StatusKind> = { error: 'overdue', warn: 'due', info: 'info' }

type Load = { state: 'loading' } | { state: 'error' } | { state: 'ready'; entries: ErrorLogEntry[] }

export interface ErrorLogSectionProps {
  /** Clipboard writer (tests). */
  copy?: (text: string) => Promise<boolean>
}

/** Settings → Error log: newest first, expand for the stack, Copy all, Clear (confirmed). */
export function ErrorLogSection({ copy = copyText }: ErrorLogSectionProps) {
  const { t, i18n } = useTranslation('settings')
  const db = useDb()
  const { settings } = useSettings()
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [version, setVersion] = useState(0)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [copying, setCopying] = useState(false)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let alive = true
    listErrorLog(db, ERROR_LOG_VIEW_LIMIT).then(
      (entries) => {
        if (alive) setLoad({ state: 'ready', entries })
      },
      (err: unknown) => {
        reportError(err, { source: 'settings.errorLog.list' })
        if (alive) setLoad({ state: 'error' })
      },
    )
    return () => {
      alive = false
    }
  }, [db, version])

  const entries = load.state === 'ready' ? load.entries : []

  const copyAll = async (): Promise<void> => {
    if (copying) return
    setCopying(true)
    try {
      await copyEntries()
    } finally {
      setCopying(false)
    }
  }

  const copyEntries = async (): Promise<void> => {
    const version = await appVersion()
    const text = formatErrorLogText(entries, { header: t('errors.reportHeader'), appVersion: `${version.version} (${version.build})`, platform: platform(), generatedAt: nowIso() })
    if (await copy(text)) {
      void haptics.success()
      toast({ message: t('errors.copied'), kind: 'success' })
    } else {
      void haptics.error()
      toast({ message: t('errors.copyFailed'), kind: 'error' })
    }
  }

  const clearAll = async (): Promise<void> => {
    setClearing(true)
    try {
      await clearErrorLog(db)
      void haptics.success()
      setConfirmOpen(false)
      toast({ message: t('errors.cleared'), kind: 'success' })
      reload()
    } catch (err) {
      reportError(err, { source: 'settings.errorLog.clear' })
      void haptics.error()
      toast({ message: t('errors.clearFailed'), kind: 'error' })
    } finally {
      setClearing(false)
    }
  }

  return (
    <SectionFrame id="errors" title={t('sections.errors.title')} description={t('errors.intro')}>
      {load.state === 'loading' ? (
        <div aria-hidden className="flex flex-col gap-2" data-testid="errors-loading">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} height={72} />
          ))}
        </div>
      ) : load.state === 'error' ? (
        <InlineNotice
          kind="error"
          action={
            <Button variant="ghost" leadingIcon={RotateCcw} onClick={reload}>
              {t('errors.retry')}
            </Button>
          }
        >
          {t('errors.loadError')}
        </InlineNotice>
      ) : entries.length === 0 ? (
        // Flat on the background (soft-surface §5b): nothing to act on, so no surface.
        <EmptyState data-testid="errors-empty" icon={CircleCheck} headingLevel={3} title={t('errors.emptyTitle')} body={t('errors.emptyBody')} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-body text-text-muted">
              <span className="numerals text-text">{formatNumeral(entries.length)}</span> {t('errors.count', { count: entries.length })}
            </p>
            <Button variant="tonal" leadingIcon={Copy} loading={copying} onClick={() => void copyAll()} data-testid="errors-copy">
              {t('errors.copyAll')}
            </Button>
          </div>
          <ListGroup label={t('sections.errors.title')} inset={false} data-testid="errors-list">
            {entries.map((entry) => (
              <ErrorRow key={entry.id} entry={entry} time={settings.time} language={i18n.language} />
            ))}
          </ListGroup>
          {/* Delete stays far from Copy (craft rules C5): a flat red text action under the list. */}
          <div>
            <Button variant="danger-ghost" leadingIcon={Trash2} onClick={() => setConfirmOpen(true)} className="-ml-5" data-testid="errors-clear">
              {t('errors.clear')}
            </Button>
          </div>
        </>
      )}
      <Dialog
        open={confirmOpen}
        role="alertdialog"
        onClose={() => {
          if (!clearing) setConfirmOpen(false)
        }}
        title={t('errors.clearTitle')}
        description={t('errors.clearBody', { count: entries.length })}
        actions={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={clearing} className="mr-auto">
              {t('common:actions.cancel')}
            </Button>
            <Button variant="danger" leadingIcon={Trash2} loading={clearing} onClick={() => void clearAll()} data-testid="errors-clear-confirm">
              {t('errors.clearConfirm')}
            </Button>
          </>
        }
      />
    </SectionFrame>
  )
}

function ErrorRow({ entry, time, language }: { entry: ErrorLogEntry; time: Parameters<typeof formatDateTime>[1]; language: string }) {
  const { t } = useTranslation('settings')
  const [open, setOpen] = useState(false)
  const detailsId = useId()
  return (
    <li className="flex list-none flex-col" data-testid="error-row">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? detailsId : undefined}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-18 w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex flex-wrap items-center gap-2">
            <StatusChip kind={LEVEL_KIND[entry.level]} size="sm" label={t(`errors.levels.${entry.level}`)} />
            <span className="numerals text-label text-text-muted">{formatDateTime(entry.at, time, language)}</span>
          </span>
          <span className="text-body break-words text-text">{entry.message}</span>
        </span>
        <span className="sr-only">{open ? t('errors.hideDetails') : t('errors.showDetails')}</span>
        <ChevronDown aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className={cn('mt-1 shrink-0 text-text-faint transition-transform duration-(--duration-1)', open && 'rotate-180')} />
      </button>
      {open ? (
        <div id={detailsId} className="flex flex-col gap-2 px-4 pb-4">
          {entry.source ? (
            <p className="text-label text-text-muted">
              {t('errors.source')}: <span className="text-text">{entry.source}</span>
            </p>
          ) : null}
          {entry.stack ? (
            <pre className="max-h-64 overflow-auto rounded-field border border-border bg-bg-sunken p-3 font-numeral text-label whitespace-pre-wrap break-words text-text">{entry.stack}</pre>
          ) : (
            <p className="text-label font-body text-text-muted">{t('errors.noStack')}</p>
          )}
        </div>
      ) : null}
    </li>
  )
}
