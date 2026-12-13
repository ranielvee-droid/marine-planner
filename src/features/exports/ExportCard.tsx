import { useTranslation } from 'react-i18next'

import { Button, Card, CardHeader, CardTitle, InlineNotice, ProgressBar } from '@/design/components'
import { CircleCheck, Download, FileSpreadsheet, FileText, ICON_SIZES, ICON_STROKE, RotateCcw, Share2, ShieldCheck } from '@/design/icons'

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

/** One export: what it contains, the options in use, Create, progress, then where it went and Share. */
export function ExportCard<K extends ExportKind>({ kind, options, run, native, onCreate, onShare }: ExportCardProps<K>) {
  const { t, i18n } = useTranslation('exports')
  // Widened from K: template-literal keys over a generic confuse i18next's key types.
  const id: ExportKind = kind
  const csv = exportFormat(kind) === 'csv'
  const Icon = csv ? FileSpreadsheet : FileText
  const titleId = `export-${kind}-title`
  const working = run.phase === 'working'
  const lines = ['line1', 'line2', 'line3'].map((line) => t(`kinds.${id}.contains.${line}`))

  return (
    <Card as="section" aria-labelledby={titleId} data-testid={`export-card-${kind}`} data-phase={run.phase} className="flex flex-col gap-4">
      <CardHeader>
        <div className="flex items-start gap-3">
          <Icon aria-hidden size={ICON_SIZES.xl} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0 text-accent-text" />
          <div className="min-w-0">
            <CardTitle id={titleId} as="h2">
              {t(`kinds.${id}.title`)}
            </CardTitle>
            <p className="text-label font-strong text-text-muted">{t(`kinds.${id}.format`)}</p>
          </div>
        </div>
      </CardHeader>

      <ul className="flex list-disc flex-col gap-1 pl-5 text-body text-text marker:text-text-faint">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {kind === 'cv' ? (
        <div className="flex flex-col gap-2">
          <p className="text-label text-text-muted">{t('kinds.cv.fitNote')}</p>
          <p className="flex items-start gap-2 text-label font-strong text-text-muted">
            <ShieldCheck aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0" />
            <span>{t('kinds.cv.never')}</span>
          </p>
        </div>
      ) : null}

      <p className="text-label text-text-muted" data-testid={`export-summary-${kind}`}>
        {optionsSummary(kind, options, t).join(' · ')}
      </p>

      <Button variant="primary" leadingIcon={Icon} loading={working} disabled={working} onClick={onCreate} fullWidth data-testid={`export-create-${kind}`}>
        {csv ? t('actions.createCsv') : t('actions.createPdf')}
      </Button>

      <div aria-live="polite" className="flex flex-col gap-3 empty:hidden">
        {run.phase === 'working' ? (
          <div className="flex flex-col gap-2" data-testid={`export-progress-${kind}`}>
            <p className="text-label font-strong text-text">{t(`progress.${run.step}`)}</p>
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
    </Card>
  )
}

function ExportResultView({ file, native, onShare, language }: { file: ExportFile; native: boolean; onShare: (file: ExportFile) => void; language: string }) {
  const { t } = useTranslation('exports')
  const size = formatFileSize(file.bytes.byteLength, language)
  const meta = [file.pageCount !== null ? t('result.pages', { count: file.pageCount }) : null, t('result.size', size)].filter(Boolean).join(' · ')
  return (
    <div className="flex flex-col gap-3" data-testid={`export-result-${file.kind}`}>
      <div className="flex items-start gap-3 rounded-card border border-status-ok-border bg-status-ok-bg p-3">
        <CircleCheck aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0 text-status-ok-fg" />
        <div className="min-w-0 flex-1">
          <p className="text-label font-strong text-status-ok-fg">{file.saved.downloaded ? t('result.downloaded') : t('result.savedTo')}</p>
          <p className="font-numeral text-body break-all text-text" data-testid={`export-file-name-${file.kind}`}>
            {file.fileName}
          </p>
          <p className="text-label text-text-muted">{meta}</p>
        </div>
      </div>
      {file.fit === 'shrunk' ? <p className="text-label text-text-muted">{t('result.shrunk')}</p> : null}
      {file.fit === 'continued' ? <InlineNotice kind="warning">{t('result.continued')}</InlineNotice> : null}
      {file.photoSkipped ? <InlineNotice kind="info">{t('result.photoSkipped')}</InlineNotice> : null}
      <Button variant="secondary" leadingIcon={native ? Share2 : Download} onClick={() => onShare(file)} fullWidth data-testid={`export-share-${file.kind}`}>
        {native ? t('actions.share') : t('actions.downloadAgain')}
      </Button>
    </div>
  )
}
