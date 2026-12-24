import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { isNative } from '@/data/platform/capacitor'
import { reportError } from '@/data/platform/errorReporting'
import { type SavedExport, saveExportFile, shareExportFile } from '@/data/platform/files'
import { haptics } from '@/data/platform/haptics'
import { Button, InlineNotice, Sheet, toast } from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { FileSpreadsheet, FileText } from '@/design/icons'
import { ExportResultView } from '@/features/exports/ExportCard'
import { CSV_MIME_TYPE, PDF_MIME_TYPE, toTranslate } from '@/features/exports/model'
import { displayOffset } from '@/features/home/dashboard'

import { dayName, monthName, useHours } from './format'
import { type RestExportFormat, buildRecord, restFileName, writeRecord } from './exports/record'
import { type MonthInput, exportRows } from './model'
import type { RestData } from './useRestData'

interface MadeFile {
  kind: string
  bytes: Uint8Array<ArrayBuffer>
  pageCount: number | null
  fileName: string
  mime: string
  saved: SavedExport
}

export interface RestExportSheetProps extends Omit<MonthInput, 'days'> {
  open: boolean
  onClose: () => void
  data: RestData
}

/** The month as a PDF to sign or a CSV; says first what is missing from it. */
export function RestExportSheet({ open, onClose, data, month, now, today, offsetMinutes, plan }: RestExportSheetProps) {
  const { t, i18n } = useTranslation('rest')
  const db = useDb()
  const hours = useHours()
  const language = i18n.language
  const [working, setWorking] = useState<RestExportFormat | null>(null)
  const [made, setMade] = useState<MadeFile | null>(null)
  const [failed, setFailed] = useState(false)
  // Another month, or opened again: the last file is not this one.
  const [shownFor, setShownFor] = useState({ month, open })
  if (shownFor.month !== month || shownFor.open !== open) {
    setShownFor({ month, open })
    setMade(null)
    setFailed(false)
  }

  const input: MonthInput = useMemo(() => ({ month, days: data.days, now, today, offsetMinutes, plan }), [month, data.days, now, today, offsetMinutes, plan])
  const rows = useMemo(() => (open ? exportRows(input) : []), [open, input])
  const recorded = rows.filter((r) => r.kind === 'recorded')
  const since = data.assignment?.signOnDate ?? null
  const missing = rows.filter((r) => r.kind === 'missing' && (since === null || r.day >= since)).length
  const waiting = recorded.filter((r) => !r.confirmed).length
  const name = monthName(month, language)

  const create = async (format: RestExportFormat): Promise<void> => {
    setWorking(format)
    setMade(null)
    setFailed(false)
    try {
      const record = await buildRecord(db, data, input)
      const { bytes, pageCount } = await writeRecord(record, format, {
        t: toTranslate(i18n),
        monthName: name,
        dayLabel: (day) => dayName(day, language),
        offsetLabel: displayOffset,
        hours,
        madeOn: formatYmdDisplay(today, language),
        now: () => new Date(),
      })
      const mime = format === 'pdf' ? PDF_MIME_TYPE : CSV_MIME_TYPE
      const saved = await saveExportFile(restFileName(month, format), bytes, mime)
      setMade({ kind: `rest-${format}`, bytes, pageCount, fileName: saved.fileName, mime, saved })
      void haptics.success()
    } catch (err) {
      reportError(err, { source: `rest.export.${format}` })
      void haptics.error()
      setFailed(true)
    } finally {
      setWorking(null)
    }
  }
  const share = async (file: MadeFile): Promise<void> => {
    try {
      if (isNative()) await shareExportFile(file.fileName, file.bytes, file.mime, { title: file.fileName, dialogTitle: t('export.share') })
      else await saveExportFile(file.fileName, file.bytes, file.mime)
    } catch (err) {
      reportError(err, { source: 'rest.export.share' })
      void haptics.error()
      toast({ message: t('export.shareFailed'), kind: 'error' })
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('export.title', { month: name })}
      description={t('export.body')}
      actions={
        recorded.length === 0 ? (
          <Button variant="secondary" onClick={onClose}>
            {t('common:actions.close')}
          </Button>
        ) : (
          <>
            <Button variant="secondary" leadingIcon={FileSpreadsheet} loading={working === 'csv'} busyLabel={t('export.creating')} disabled={working !== null} onClick={() => void create('csv')} data-testid="rest-export-csv">
              {t('export.csv')}
            </Button>
            <Button variant="primary" leadingIcon={FileText} loading={working === 'pdf'} busyLabel={t('export.creating')} disabled={working !== null} onClick={() => void create('pdf')} data-testid="rest-export-pdf">
              {t('export.pdf')}
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-4" data-testid="rest-export-sheet">
        {recorded.length === 0 ? (
          <InlineNotice kind="info">{t('export.none')}</InlineNotice>
        ) : (
          <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-body text-text marker:text-text-faint">
            <li>{t('export.recorded', { count: recorded.length })}</li>
            {missing > 0 ? <li>{t('export.missing', { count: missing })}</li> : null}
            {waiting > 0 ? <li>{t('export.toConfirm', { count: waiting })}</li> : null}
            {rows.some((r) => r.kind === 'open') ? <li>{t('export.open')}</li> : null}
          </ul>
        )}
        <div aria-live="polite" className="flex flex-col gap-3 empty:hidden">
          {made ? <ExportResultView file={made} native={isNative()} onShare={(file) => void share(file)} language={language} /> : null}
          {failed ? <InlineNotice kind="error">{t('export.failed')}</InlineNotice> : null}
        </div>
      </div>
    </Sheet>
  )
}
