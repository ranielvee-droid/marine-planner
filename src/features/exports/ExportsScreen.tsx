import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import { useDb, useSettings } from '@/app/providers'
import type { AttachmentFileStore } from '@/data/attachments'
import { isNative } from '@/data/platform/capacitor'
import { reportError } from '@/data/platform/errorReporting'
import { type SavedExport, saveExportFile, shareExportFile } from '@/data/platform/files'
import { haptics } from '@/data/platform/haptics'
import { InlineNotice, PageContainer, PageGrid, toast } from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { todayYmd } from '@/lib/dates'

import { ExportCard, type RunState } from './ExportCard'
import { ExportOptionsDialog } from './ExportOptionsDialog'
import { NoPersonError } from './loadExportData'
import { DEFAULT_OPTIONS, EXPORT_KINDS, type ExportKind, type ExportOptionsByKind, isExportKind, nextFrame, toTranslate } from './model'
import { type ExportFile, runExport } from './runExport'

export interface ExportsScreenProps {
  /** Android share sheet vs web download (tests). Default: the running platform. */
  native?: boolean
  /** Injected in tests. */
  save?: (fileName: string, bytes: Uint8Array, mime: string) => Promise<SavedExport>
  share?: (file: ExportFile, dialogTitle: string) => Promise<boolean>
  store?: AttachmentFileStore
  now?: () => Date
}

/** URL state: `?options=cv|registerPdf|registerCsv` opens that export's options (screenshots, Back closes it). */
const OPTIONS_PARAM = 'options'

const IDLE: Record<ExportKind, RunState> = { cv: { phase: 'idle' }, registerPdf: { phase: 'idle' }, registerCsv: { phase: 'idle' } }

function defaultShare(file: ExportFile, dialogTitle: string): Promise<boolean> {
  return shareExportFile(file.fileName, file.bytes, file.mime, { title: file.fileName, dialogTitle })
}

/**
 * `/me/exports` (inside the Me lock): one card per export. "Create" opens the options, then the
 * file is made on the device, saved (Android: Documents/SeafarerAssistant/Exports; web: a
 * download) and can be shared. One column on phones and medium tablets (each card puts its contents
 * beside its action from about 600 dp of card); a card grid from 840 dp: the CV across the top and
 * the two registers under it, then three columns from 1200 dp (final review #1). The Create buttons
 * stay secondary: the one primary of a flow is the options sheet's Create.
 */
export default function ExportsScreen({ native = isNative(), save = saveExportFile, share = defaultShare, store, now = () => new Date() }: ExportsScreenProps = {}) {
  const { t, i18n } = useTranslation('exports')
  const db = useDb()
  const { settings } = useSettings()
  const [params, setParams] = useSearchParams()
  const [options, setOptions] = useState<ExportOptionsByKind>(DEFAULT_OPTIONS)
  const [runs, setRuns] = useState<Record<ExportKind, RunState>>(IDLE)
  const language = i18n.language

  const requested = params.get(OPTIONS_PARAM)
  const openKind = isExportKind(requested) ? requested : null

  const setRun = useCallback((kind: ExportKind, run: RunState) => setRuns((all) => ({ ...all, [kind]: run })), [])

  const closeOptions = useCallback(() => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete(OPTIONS_PARAM)
        return next
      },
      { replace: true },
    )
  }, [setParams])

  const openOptions = (kind: ExportKind): void => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set(OPTIONS_PARAM, kind)
        return next
      },
      { replace: true },
    )
  }

  const numberFormat = useMemo(() => {
    try {
      return new Intl.NumberFormat(language)
    } catch {
      return new Intl.NumberFormat('en')
    }
  }, [language])

  const create = async <K extends ExportKind>(kind: K, chosen: ExportOptionsByKind[K]): Promise<void> => {
    setOptions((all) => ({ ...all, [kind]: chosen }))
    closeOptions()
    setRun(kind, { phase: 'working', step: 'reading' })
    try {
      const file = await runExport(
        db,
        kind,
        chosen,
        {
          t: toTranslate(i18n),
          formatDate: (ymd) => formatYmdDisplay(ymd, language),
          formatNumber: (n) => numberFormat.format(n),
          now,
          today: todayYmd(settings.time.zoneOffsetMinutes, now()),
          alerts: settings.alerts,
          seaServiceSettings: settings.seaService,
          yieldToUi: nextFrame,
        },
        { save, store, onStep: (step) => setRun(kind, { phase: 'working', step }) },
      )
      setRun(kind, { phase: 'done', file })
      void haptics.success()
    } catch (err) {
      const noPerson = err instanceof NoPersonError
      if (!noPerson) reportError(err, { source: `exports.${kind}` })
      setRun(kind, { phase: 'error', noPerson })
      void haptics.error()
    }
  }

  const shareFile = async (file: ExportFile): Promise<void> => {
    try {
      if (native) {
        if (await share(file, t('actions.share'))) void haptics.tap()
      } else {
        await save(file.fileName, file.bytes, file.mime)
      }
    } catch (err) {
      reportError(err, { source: 'exports.share' })
      void haptics.error()
      toast({ message: t('result.shareFailed'), kind: 'error' })
    }
  }

  return (
    <PageContainer variant="dashboard" className="flex flex-col gap-4 medium:gap-5" data-testid="exports-screen">
      {/* The intro and the shared-folder note are guidance: flat, at a reading width. */}
      <p className="max-w-[68ch] text-body text-text-muted">{t('intro')}</p>
      <InlineNotice kind="caution" compact className="max-w-[68ch]" data-testid="exports-shared-folder">
        {t('sharedFolderNote')} {t('sharedFolderDelete')}
      </InlineNotice>
      <PageGrid columns={3}>
        {EXPORT_KINDS.map((kind) => (
          <ExportCard
            key={kind}
            className={kind === 'cv' ? 'expanded:col-span-2 wide:col-span-1' : undefined}
            kind={kind}
            options={options[kind]}
            run={runs[kind]}
            native={native}
            onCreate={() => openOptions(kind)}
            onShare={(file) => void shareFile(file)}
          />
        ))}
      </PageGrid>
      {openKind ? (
        <ExportOptionsDialog
          key={openKind}
          kind={openKind}
          open
          initial={options[openKind]}
          onCancel={closeOptions}
          onCreate={(chosen) => void create(openKind, chosen)}
        />
      ) : null}
    </PageContainer>
  )
}
