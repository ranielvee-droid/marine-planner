import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useDb } from '@/app/providers'
import { DetailTitle } from '@/app/shell/pageTitle'
import { deleteChecklistRecordAndFiles, getDefaultAttachmentStore, readAttachmentFile } from '@/data/attachments'
import { isNative } from '@/data/platform/capacitor'
import { reportError } from '@/data/platform/errorReporting'
import { type SavedExport, saveExportFile, shareExportFile } from '@/data/platform/files'
import { haptics } from '@/data/platform/haptics'
import { type ChecklistRecordWithItems, getChecklistRecord, getShip, listAttachmentsFor } from '@/data/repositories'
import {
  Button,
  Dialog,
  FactList,
  Figures,
  ImageViewer,
  InlineNotice,
  ListGroup,
  ListItem,
  PageContainer,
  SectionHeader,
  Skeleton,
  StatusChip,
  toast,
} from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { CircleCheck, FileText, ICON_STROKE, Image as ImageIcon, Minus, Share2, Trash2, TriangleAlert } from '@/design/icons'
import { useSuccessFlash } from '@/design/motionHooks'
import { groupBySection } from '@/domain/checklistRun'
import { formatZoneOffset } from '@/lib/dates'

import { countResults, resultChip } from './model'
import { defectHref } from './paths'
import { useShipClock } from './useShipContext'

export interface RecordDetailProps {
  recordId: string
  onDeleted: () => void
  /** After a delete (the list's last-run dates change). */
  onChanged?: () => void
}

/**
 * One dated checklist record: when and by whom, each line's result and note under its section, the
 * defects it raised (each opens the defect), the record as a PDF (saved, then shared), and Delete.
 * Records keep their own copy of the lines, so editing the checklist later never changes them.
 */
export function RecordDetail({ recordId, onDeleted, onChanged }: RecordDetailProps) {
  const { t, i18n } = useTranslation('ship-checks')
  const { t: tAll } = useTranslation()
  const db = useDb()
  const navigate = useNavigate()
  const { today, language } = useShipClock()
  const [data, setData] = useState<{ record: ChecklistRecordWithItems; photos: Map<string, string> } | null | 'missing' | 'error'>(null)
  const [pdf, setPdf] = useState<{ phase: 'idle' | 'working' } | { phase: 'done'; file: { fileName: string; bytes: Uint8Array; mime: string }; saved: SavedExport }>({ phase: 'idle' })
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [viewer, setViewer] = useState<{ src: string; label: string } | null>(null)
  const pdfDone = useSuccessFlash(pdf.phase === 'done' ? pdf.file : null)

  useEffect(() => {
    let alive = true
    const urls: string[] = []
    void (async () => {
      try {
        const record = await getChecklistRecord(db, recordId)
        if (!record) {
          if (alive) setData('missing')
          return
        }
        // Photos of the defect lines (attachment rows of 'checklist_record_item'), as object URLs.
        const photos = new Map<string, string>()
        for (const line of record.items.filter((i) => i.result === 'defect')) {
          const [first] = await listAttachmentsFor(db, 'checklist_record_item', line.id)
          if (!first || !first.mime.startsWith('image/')) continue
          const found = await readAttachmentFile(db, getDefaultAttachmentStore(), first.id)
          if (!found) continue
          const url = URL.createObjectURL(new Blob([new Uint8Array(found.bytes)], { type: first.mime }))
          urls.push(url)
          photos.set(line.id, url)
        }
        if (alive) setData({ record, photos })
      } catch (err) {
        reportError(err, { source: 'checklists.record' })
        if (alive) setData('error')
      }
    })()
    return () => {
      alive = false
      for (const url of urls) URL.revokeObjectURL(url)
    }
  }, [db, recordId])

  const createPdf = useCallback(async (): Promise<void> => {
    if (!data || typeof data === 'string') return
    setPdf({ phase: 'working' })
    try {
      const ship = await getShip(db, data.record.record.shipId)
      const reports = await import('@/data/ship/reports')
      const file = await reports.generateChecklistRecordsPdf([data.record], {
        t: (key, options) => i18n.t(key, options ?? {}),
        today,
        formatDate: (ymd) => formatYmdDisplay(ymd, language),
        ship: { name: ship?.name ?? '', imo: ship?.imo ?? null },
      })
      const saved = await saveExportFile(file.fileName, file.bytes, file.mime)
      setPdf({ phase: 'done', file, saved })
      void haptics.success()
      toast({ message: saved.downloaded ? t('record.pdfDownloaded') : t('record.pdfSaved', { name: saved.fileName }), kind: 'success' })
    } catch (err) {
      reportError(err, { source: 'checklists.recordPdf' })
      void haptics.error()
      setPdf({ phase: 'idle' })
      toast({ message: t('record.pdfFailed'), kind: 'error' })
    }
  }, [data, db, i18n, today, language, t])

  const sharePdf = async (): Promise<void> => {
    if (pdf.phase !== 'done') return
    try {
      await shareExportFile(pdf.file.fileName, pdf.file.bytes, pdf.file.mime, { title: pdf.file.fileName, dialogTitle: t('record.sharePdf') })
    } catch (err) {
      reportError(err, { source: 'checklists.recordShare' })
      void haptics.error()
      toast({ message: t('record.shareFailed'), kind: 'error' })
    }
  }

  const confirmDelete = async (): Promise<void> => {
    setDeleting(true)
    try {
      const result = await deleteChecklistRecordAndFiles(db, getDefaultAttachmentStore(), recordId)
      setDeleteOpen(false)
      void haptics.success()
      toast({ message: t('record.deleted'), kind: 'success' })
      if (result.failedFiles.length > 0) toast({ message: t('record.filesLeft'), kind: 'info' })
      onChanged?.()
      onDeleted()
    } catch (err) {
      reportError(err, { source: 'checklists.recordDelete' })
      void haptics.error()
      toast({ message: t('record.deleteFailed'), kind: 'error' })
    } finally {
      setDeleting(false)
    }
  }

  if (data === null) {
    return (
      <PageContainer className="flex flex-col gap-4" aria-hidden data-testid="checklist-record-loading">
        <Skeleton width="50%" height={32} />
        <Skeleton height={160} />
        <Skeleton height={240} />
      </PageContainer>
    )
  }
  if (data === 'missing' || data === 'error') {
    return (
      <PageContainer className="flex flex-col gap-3" data-testid="checklist-record-missing">
        <h2 className="visually-hidden" data-detail-heading>
          {t('screen.notFoundTitle')}
        </h2>
        <InlineNotice kind={data === 'error' ? 'error' : 'info'}>{data === 'error' ? t('screen.loadError') : t('record.notFound')}</InlineNotice>
      </PageContainer>
    )
  }

  const { record, items, defects } = data.record
  const counts = countResults(items)
  const sections = groupBySection(items)
  const date = formatYmdDisplay(record.performedDate, language)
  const T = (k: string, o?: Record<string, unknown>) => tAll(k, o ?? {})

  return (
    <PageContainer className="flex flex-col gap-5" data-testid="checklist-record" data-record-id={record.id}>
      <DetailTitle>{record.templateTitle}</DetailTitle>

      {/* A short summary of plain lines: flat on the panel (soft-surface §5b), no raised card. */}
      <section aria-labelledby="record-summary-title" className="flex flex-col gap-4" data-testid="record-summary">
        <h3 id="record-summary-title" className="text-title font-strong text-text">
          {t('record.summaryTitle')}
        </h3>
        <FactList
          layout="stack"
          size="body"
          facts={[
            { label: t('record.date'), value: <Figures text={date} /> },
            record.performedTime ? { label: t('record.time'), value: `${record.performedTime} ${formatZoneOffset(record.zoneOffsetMinutes)}`, numeric: true } : null,
            { label: t('record.by'), value: record.performedBy || t('record.noName') },
            { label: t('template.frequency'), value: tAll(`shipregister:checklists.frequency.${record.frequency}`) },
          ]}
        />
        <div className="flex flex-wrap gap-2" data-testid="record-counts">
          {counts.defect > 0 ? <StatusChip kind="overdue" label={t('record.countDefect', { count: counts.defect })} /> : null}
          <StatusChip kind="ok" label={t('record.countOk', { count: counts.ok })} />
          {counts.na > 0 ? <StatusChip kind="neutral" label={t('record.countNa', { count: counts.na })} /> : null}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            leadingIcon={FileText}
            loading={pdf.phase === 'working'}
            busyLabel={t('record.creatingPdf')}
            successLabel={t('record.pdfDone')}
            success={pdfDone}
            onClick={() => void createPdf()}
            data-testid="record-pdf"
          >
            {t('record.createPdf')}
          </Button>
          {pdf.phase === 'done' && isNative() ? (
            <Button variant="ghost" leadingIcon={Share2} onClick={() => void sharePdf()} data-testid="record-share">
              {t('record.sharePdf')}
            </Button>
          ) : null}
        </div>
      </section>

      {defects.length > 0 ? (
        <section aria-labelledby="record-defects-title" className="flex flex-col gap-2">
          <SectionHeader as="h3" id="record-defects-title" title={t('record.defectsTitle')} description={t('record.defectsHint')} />
          <ListGroup label={t('record.defectsTitle')} data-testid="record-defects">
            {defects.map((defect) => (
              <ListItem
                key={defect.id}
                leadingIcon={TriangleAlert}
                title={defect.description}
                supporting={
                  <FactList
                    facts={[
                      t('record.defectOpened', { date: formatYmdDisplay(defect.openedDate, language) }),
                      defect.closedDate ? t('record.defectClosedOn', { date: formatYmdDisplay(defect.closedDate, language) }) : null,
                    ]}
                  />
                }
                trailing={
                  defect.closedDate ? <StatusChip kind="ok" size="sm" label={t('record.defectClosed')} /> : <StatusChip kind="overdue" size="sm" label={t('record.defectOpen')} />
                }
                chevron
                onSelect={() => void navigate(defectHref(defect.id))}
                data-testid="record-defect-row"
              />
            ))}
          </ListGroup>
        </section>
      ) : null}

      <section aria-labelledby="record-lines-title" className="flex flex-col gap-2">
        <SectionHeader as="h3" id="record-lines-title" title={t('record.linesTitle')} />
        <div className="flex flex-col gap-4" data-testid="record-lines">
          {sections.map((section, index) => (
            <div key={`${section.section ?? ''}-${index}`} className="flex flex-col gap-1">
              {section.section ? <h4 className="text-label font-strong text-text-muted">{section.section}</h4> : null}
              <ul className="m-0 flex list-none flex-col p-0">
                {section.lines.map(({ line }) => {
                  const chip = resultChip(line.result, T)
                  const photo = data.photos.get(line.id)
                  return (
                    <li key={line.id} className="flex flex-col gap-1 border-b border-divider py-3 last:border-b-0" data-testid="record-line" data-result={line.result}>
                      <div className="flex items-start justify-between gap-3">
                        <span className="min-w-0 text-body text-text">{line.text}</span>
                        {line.result === 'defect' ? (
                          <StatusChip kind={chip.kind} label={chip.label} size="sm" />
                        ) : (
                          // OK and N/A stay quiet (icon + word, no fill) so the defects stand out (Von Restorff, E3).
                          <span className="inline-flex shrink-0 items-center gap-1.5 pt-0.5 text-label font-strong text-text-muted">
                            {line.result === 'ok' ? <CircleCheck aria-hidden size={16} strokeWidth={ICON_STROKE} /> : <Minus aria-hidden size={16} strokeWidth={ICON_STROKE} />}
                            {chip.label}
                          </span>
                        )}
                      </div>
                      {line.note ? <p className="text-body text-text-muted">{line.note}</p> : null}
                      {photo ? (
                        <div>
                          <Button variant="ghost" leadingIcon={ImageIcon} className="-ml-3" onClick={() => setViewer({ src: photo, label: line.text })} data-testid="record-line-photo">
                            {t('record.viewPhoto')}
                          </Button>
                        </div>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {record.notes ? (
        <section aria-labelledby="record-notes-title" className="flex flex-col gap-1">
          <h3 id="record-notes-title" className="text-title font-strong text-text">
            {t('record.notes')}
          </h3>
          <p className="text-body whitespace-pre-line text-text">{record.notes}</p>
        </section>
      ) : null}

      <div className="border-t border-divider pt-4">
        <Button variant="danger-ghost" leadingIcon={Trash2} onClick={() => setDeleteOpen(true)} className="-ml-3" data-testid="record-delete">
          {t('record.delete')}
        </Button>
      </div>

      <Dialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        role="alertdialog"
        title={t('record.deleteTitle')}
        description={defects.length > 0 ? t('record.deleteBodyDefects', { count: defects.length }) : t('record.deleteBody')}
        actions={
          <>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              {tAll('common:actions.cancel')}
            </Button>
            <Button variant="danger" leadingIcon={Trash2} loading={deleting} onClick={() => void confirmDelete()} data-testid="record-delete-confirm">
              {t('record.delete')}
            </Button>
          </>
        }
      />
      <ImageViewer
        open={viewer !== null}
        onClose={() => setViewer(null)}
        title={viewer?.label ?? ''}
        pages={viewer ? [{ id: 'photo', label: t('record.photo'), src: viewer.src, alt: t('record.photoAlt', { line: viewer.label }), kind: 'image' }] : []}
      />
    </PageContainer>
  )
}
