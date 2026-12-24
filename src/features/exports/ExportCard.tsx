import { useTranslation } from 'react-i18next'

import { Button, Card, CardHeader, CardTitle, FactList, IconTile, InlineNotice, ProgressBar, SuccessCheck } from '@/design/components'
import { cn } from '@/design/cn'
import { PROGRESS_DELAY_MS, useDelayedFlag, useSuccessFlash } from '@/design/motionHooks'
import { Download, FileSpreadsheet, FileText, ICON_SIZES, ICON_STROKE, RotateCcw, Share2, ShieldCheck } from '@/design/icons'

import { type CvOptions, type ExportKind, type ExportOptionsByKind, type RegisterOptions, exportFormat, formatFileSize } from './model'
import type { ExportFile, ExportStep } from './runExport'

export type RunState = { phase: 'idle' } | { phase: 'working'; step: ExportStep } | { phase: 'done'; file: ExportFile } | { phase: 'error'; noPerson: boolean }

export interface ExportCardProps<K extends ExportKind> {
  kind: K
  options: ExportOptionsByKind[K]
  run: RunState
  /** Android: share sheet; web: download again. */
  native: boolean
  onCreate: () => void
  onShare: (file: ExportFile) => void
  className?: string
}

function optionsSummary(kind: ExportKind, options: CvOptions | RegisterOptions, t: (key: string) => string): string[] {
  const parts = [options.maskNumbers ? t('optionsSummary.masked') : t('optionsSummary.fullNumbers')]
  if (kind === 'cv') {
    const cv = options as CvOptions
    parts.push(cv.includePhoto ? t('optionsSummary.photoOn') : t('optionsSummary.photoOff'))
    parts.push(cv.includeNextOfKin ? t('optionsSummary.kinOn') : t('optionsSummary.kinOff'))
  } else {
    const reg = options as RegisterOptions
    parts.unshift(t(`filters.${reg.filter}`))
    if (reg.includeSuperseded && reg.filter === 'all') parts.push(t('optionsSummary.history'))
  }
  return parts
}

/**
 * One export: what it contains, then the action column (the options in use, Create, progress, where
 * it went and Share). Create is outlined: the filled primary is the options sheet's Create, so the
 * screen never shows three filled buttons side by side. From about 600 dp of card the two sit side
 * by side.
 */
export function ExportCard<K extends ExportKind>({ kind, options, run, native, onCreate, onShare, className }: ExportCardProps<K>) {
  const { t, i18n } = useTranslation('exports')
  // Widened from K: template-literal keys over a generic confuse i18next's key types.
  const id: ExportKind = kind
  const csv = exportFormat(kind) === 'csv'
  const Icon = csv ? FileSpreadsheet : FileText
  const titleId = `export-${kind}-title`
  const working = run.phase === 'working'
  // Tablets (rich tier): Create → Creating… → Done for a moment, then Create again. Phones: unchanged.
  const doneFlash = useSuccessFlash(run.phase === 'done' ? run.file : null)
  // Doherty threshold (craft rules F17): the busy Create button answers at once; the step-by-step
  // progress only appears if the export takes longer than a second.
  const showProgress = useDelayedFlag(working, PROGRESS_DELAY_MS)
  const lines = ['line1', 'line2', 'line3'].map((line) => t(`kinds.${id}.contains.${line}`))

  return (
    <Card as="section" aria-labelledby={titleId} data-testid={`export-card-${kind}`} data-phase={run.phase} className={cn('@container', className)}>
      <CardHeader>
        <div className="flex items-start gap-3">
          <IconTile icon={Icon} tone={csv ? 'teal' : 'azure'} size="md" />
          <div className="min-w-0">
            <CardTitle id={titleId} as="h2">
              {t(`kinds.${id}.title`)}
            </CardTitle>
            {/* "PDF" and "One A4 page" as separate facts, never joined with " · " (craft rule D2). */}
            <FactList facts={[t(`kinds.${id}.fileType`), t(`kinds.${id}.format`)]} className="font-strong" data-testid={`export-format-${kind}`} />
          </div>
        </div>
      </CardHeader>

      <div className="mt-4 grid grid-cols-1 gap-4 @min-[600px]:grid-cols-[minmax(0,1fr)_minmax(15rem,18rem)] @min-[600px]:gap-8">
        <div className="flex min-w-0 flex-col gap-3">
          <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-body text-text marker:text-text-faint">
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {kind === 'cv' ? (
            <>
              <p className="text-label text-text-muted">{t('kinds.cv.fitNote')}</p>
              <p className="flex items-start gap-2 text-label font-strong text-text-muted">
                <ShieldCheck aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
                <span>{t('kinds.cv.never')}</span>
              </p>
            </>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <FactList facts={optionsSummary(kind, options, t)} data-testid={`export-summary-${kind}`} />
          <Button
            variant="secondary"
            leadingIcon={Icon}
            loading={working}
            disabled={working}
            onClick={onCreate}
            fullWidth
            busyLabel={t('actions.creating')}
            successLabel={t('common:actions.done')}
            success={doneFlash}
            data-testid={`export-create-${kind}`}
          >
            {csv ? t('actions.createCsv') : t('actions.createPdf')}
          </Button>

          <div aria-live="polite" className="flex flex-col gap-3 empty:hidden">
            {run.phase === 'working' && showProgress ? (
              <div data-testid={`export-progress-${kind}`}>
                <ProgressBar label={t('progress.label')} valueText={t(`progress.${run.step}`)} />
              </div>
            ) : null}
            {run.phase === 'done' ? <ExportResultView file={run.file} native={native} onShare={onShare} language={i18n.language} /> : null}
            {run.phase === 'error' ? (
              <InlineNotice
                kind="error"
                action={
                  run.noPerson ? undefined : (
                    <Button variant="ghost" leadingIcon={RotateCcw} onClick={onCreate}>
                      {t('retry')}
                    </Button>
                  )
                }
              >
                {run.noPerson ? t('noPerson') : t('result.failed')}
              </InlineNotice>
            ) : null}
          </div>
        </div>
      </div>
    </Card>
  )
}

/** Where the file went, its name, pages and size, and Share (Android) or Download again. */
export function ExportResultView<F extends Omit<ExportFile, 'kind'> & { kind: string }>({ file, native, onShare, language }: { file: F; native: boolean; onShare: (file: F) => void; language: string }) {
  const { t } = useTranslation('exports')
  const size = formatFileSize(file.bytes.byteLength, language)
  const meta = [file.pageCount !== null ? t('result.pages', { count: file.pageCount }) : null, t('result.size', size)]
  return (
    <div className="flex flex-col gap-3" data-testid={`export-result-${file.kind}`}>
      <div className="flex items-start gap-3 rounded-card border border-status-ok-border bg-status-ok-bg p-3">
        {/* Tablets: the check draws as the result appears (the words below say it was saved). */}
        <SuccessCheck size={ICON_SIZES.md} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-label font-strong text-status-ok-fg">{file.saved.downloaded ? t('result.downloaded') : t('result.savedTo')}</p>
          <p className="font-numeral text-body break-all text-text" data-testid={`export-file-name-${file.kind}`}>
            {file.fileName}
          </p>
          <FactList facts={meta} data-testid={`export-meta-${file.kind}`} />
        </div>
      </div>
      {file.fit === 'shrunk' ? <p className="text-label text-text-muted">{t('result.shrunk')}</p> : null}
      {file.fit === 'continued' ? <InlineNotice kind="caution">{t('result.continued')}</InlineNotice> : null}
      {file.photoSkipped ? <InlineNotice kind="info">{t('result.photoSkipped')}</InlineNotice> : null}
      <Button variant="secondary" leadingIcon={native ? Share2 : Download} onClick={() => onShare(file)} fullWidth data-testid={`export-share-${file.kind}`}>
        {native ? t('actions.share') : t('actions.downloadAgain')}
      </Button>
    </div>
  )
}
