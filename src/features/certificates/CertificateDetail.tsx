import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useDb } from '@/app/providers'
import { DetailTitle } from '@/app/shell/pageTitle'
import { getDefaultAttachmentStore, deleteCertificateAndFiles } from '@/data/attachments'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { getRenewalHistory, setCertificateWorkflow, updateCertificate, type CertificatePatch } from '@/data/repositories'
import {
  AutosaveIndicator,
  Button,
  Card,
  CardHeader,
  CardTitle,
  DateField,
  Dialog,
  Figures,
  InlineNotice,
  KeyValue,
  ListGroup,
  ListItem,
  PageContainer,
  PillGroup,
  toast,
  type DateQuick,
} from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { ArrowLeft, ChevronDown, CircleDashed, History, ListChecks, Pencil, RotateCw, Send, Trash2 } from '@/design/icons'
import { getCertificatePreset, isCourseType } from '@/domain/certificatePresets'
import type { NextContractReason } from '@/domain/expiry'
import { CERTIFICATE_WORKFLOWS, ORIGINAL_LOCATIONS, type Certificate, type CertificateWorkflow, type OriginalLocation, type Ymd } from '@/domain/types'
import { AutosaveField, type FieldParse } from '@/features/ship/AutosaveField'

import { requestAlertsReschedule } from './alerts'
import { AutosaveNotes } from './fields'
import { readOptionalText, useImmediateSave } from './fieldUtils'
import { type RegisterEntry, healthBucket, presetTypeLabel } from './model'
import { CertificateStatusChip, FigureLine, StatusExplain, WorkflowTag } from './parts'
import { RenewSheet } from './RenewSheet'
import { PinnedScanPreview } from './ScanPreviewPanel'
import { ScansSection } from './ScansSection'
import { TypePicker } from './TypePicker'
import type { ScansApi } from './useScans'

export interface CertificateDetailProps {
  entry: RegisterEntry
  scans: ScansApi
  /**
   * Where the scans are: `inline` slots in the form (phone, short windows); `pinned` slots plus a compact
   * preview pinned at the top while the form scrolls (two panels on a tall window); `panel` none here,
   * the third panel has them (>= 1200 dp).
   */
  scansLayout: 'inline' | 'pinned' | 'panel'
  today: Ymd
  onSaved: (cert: Certificate) => void
  onRenewed: (current: Certificate, previous: Certificate) => void
  onDeleted: (cert: Certificate) => void
  onOpen: (id: string) => void
  /** This record's result in the next-contract check, when it fails. */
  contractIssue?: { reason: NextContractReason; date: string } | null
  autosaveDelay?: number
}

const WORKFLOW_ICONS = { none: CircleDashed, in_renewal: RotateCw, submitted_to_agency: Send } as const

/**
 * One document: status with its reason (and Renew beside the placard when it needs attention), the
 * renewal progress, scans, every field (autosaved field by field), renewal history and Delete. An older
 * (renewed) version is shown read-only with a way back to the current one.
 */
export function CertificateDetail({ entry, scans, scansLayout, today, onSaved, onRenewed, onDeleted, onOpen, contractIssue, autosaveDelay }: CertificateDetailProps) {
  const { t, i18n } = useTranslation('certificates')
  const db = useDb()
  const navigate = useNavigate()
  const cert = entry.cert
  const readOnly = cert.supersededById !== null
  const [history, setHistory] = useState<Certificate[] | null>(null)
  const [typeOpen, setTypeOpen] = useState(false)
  const [renewOpen, setRenewOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  // Progressive disclosure (craft rule E8): revalidation and the course fields are rare. When all of them
  // are empty they wait behind "More details"; once opened (or once any has a value) they stay.
  const [moreOpen, setMoreOpen] = useState(() => Boolean(cert.revalidationDate || cert.trainingCentre || cert.courseStartDate || cert.courseEndDate))

  useEffect(() => {
    let alive = true
    getRenewalHistory(db, cert.id)
      .then((rows) => {
        if (alive) setHistory(rows)
      })
      .catch((err: unknown) => {
        reportError(err, { source: 'certificates.history' })
        if (alive) setHistory([])
      })
    return () => {
      alive = false
    }
  }, [db, cert.id])

  const save = useCallback(
    async (patch: CertificatePatch): Promise<void> => {
      const updated = await updateCertificate(db, cert.id, patch)
      onSaved(updated)
      requestAlertsReschedule(db)
    },
    [db, cert.id, onSaved],
  )

  const confirmDelete = async (): Promise<void> => {
    setDeleting(true)
    try {
      const result = await deleteCertificateAndFiles(db, getDefaultAttachmentStore(), cert.id)
      setDeleteOpen(false)
      void haptics.success()
      toast({ message: t('delete.done', { label: entry.label }), kind: 'success' })
      if (result.failedFiles.length > 0) toast({ message: t('delete.filesLeft'), kind: 'info' })
      requestAlertsReschedule(db)
      onDeleted(cert)
    } catch (err) {
      reportError(err, { source: 'certificates.delete' })
      void haptics.error()
      toast({ message: t('delete.failed'), kind: 'error' })
    } finally {
      setDeleting(false)
    }
  }

  const formatDate = (ymd: string | null): string => (ymd ? formatYmdDisplay(ymd, i18n.language) : '')
  const hasCourse = Boolean(cert.trainingCentre || cert.courseStartDate || cert.courseEndDate)
  const showCourse = isCourseType(cert) || hasCourse
  const text: FieldParse<string | null> = readOptionalText(300)
  const textError = (code: string): string => (code === 'required' ? t('fields.numberRequired') : t('fields.tooLong'))
  const shareLabel = presetTypeLabel(cert, (k) => t(k))
  const bucket = healthBucket(entry.status)
  // Renew sits beside the placard when the document needs it; otherwise under Renewal history.
  const renewUrgent = !readOnly && (bucket === 'expired' || bucket === 'expiring_soon' || Boolean(contractIssue))

  // The record name is the one large title: on a single-pane phone it moves into the app bar (and this
  // renders nothing); beside the list it is the detail's own heading (final review #2).
  const header = <DetailTitle data-testid="cert-detail-title">{entry.label}</DetailTitle>

  // The verb on the confirm repeats the button the officer tapped ("Delete document", "Delete this version").
  const deleteLabel = readOnly ? t('detail.deleteVersion') : t('detail.delete')
  const previous = history && history.length > 0 ? history[0] : null
  const deleteBody = readOnly
    ? t('delete.olderBody')
    : previous
      ? previous.noExpiry || !previous.expiryDate
        ? t('delete.currentWithHistoryBodyNoDate')
        : t('delete.currentWithHistoryBody', { date: formatDate(previous.expiryDate) })
      : scans.count > 0
        ? t('delete.bodyScans', { count: scans.count })
        : t('delete.body')
  const deleteDialog = (
    <Dialog
      open={deleteOpen}
      onClose={() => setDeleteOpen(false)}
      role="alertdialog"
      title={readOnly ? t('delete.olderTitle') : t('delete.title', { label: entry.label })}
      description={deleteBody}
      actions={
        <>
          {/* Cancel and the destructive verb sit on opposite sides of the row (craft rule C5). */}
          <Button variant="secondary" disabled={deleting} onClick={() => setDeleteOpen(false)} className="mr-auto">
            {t('common:actions.cancel')}
          </Button>
          <Button variant="danger" leadingIcon={Trash2} loading={deleting} busyLabel={t('delete.busy')} onClick={() => void confirmDelete()} data-testid="cert-delete-confirm">
            {deleteLabel}
          </Button>
        </>
      }
    />
  )
  const deleteButton = (
    <div className="border-t border-divider pt-4">
      <Button variant="danger-ghost" onClick={() => setDeleteOpen(true)} className="-ml-3" data-testid="cert-delete">
        {deleteLabel}
      </Button>
    </div>
  )

  const historySection = (
    // A history with nothing in it and no Renew inside is a plain note: flat, not a raised group.
    <Card
      as="section"
      variant={history !== null && history.length === 0 && (readOnly || renewUrgent) ? 'flat' : 'raised'}
      aria-labelledby="cert-history-title"
      className="flex flex-col gap-3"
      data-testid="cert-history"
    >
      <CardHeader>
        <CardTitle id="cert-history-title" as="h3">
          {t('detail.history')}
        </CardTitle>
      </CardHeader>
      {history === null ? null : history.length === 0 ? (
        <p className="text-body text-text-muted">{readOnly ? t('detail.historyEmptyOld') : t('detail.historyEmpty')}</p>
      ) : (
        <ListGroup variant="plain" label={t('detail.history')} className="-mx-4 medium:-mx-5">
          {history.map((old) => (
            <ListItem
              key={old.id}
              leadingIcon={History}
              data-testid="cert-history-row"
              title={<HistoryRange from={formatDate(old.issueDate)} to={old.noExpiry ? null : formatDate(old.expiryDate)} />}
              supporting={old.number ? <span className="numerals">{old.number}</span> : undefined}
              chevron
              onSelect={() => onOpen(old.id)}
            />
          ))}
        </ListGroup>
      )}
      {!readOnly && !renewUrgent ? (
        <div className="flex flex-col items-start gap-2 border-t border-divider pt-3">
          <p className="text-body text-text-muted">{t('detail.renewHint')}</p>
          <Button variant="secondary" leadingIcon={RotateCw} onClick={() => setRenewOpen(true)} data-testid="cert-renew">
            {t('detail.renew')}
          </Button>
        </div>
      ) : null}
    </Card>
  )

  if (readOnly) {
    return (
      <PageContainer className="flex flex-col gap-4 medium:gap-5" data-testid="cert-detail" data-readonly="true">
        {header}
        <InlineNotice
          kind="info"
          title={t('detail.oldVersionTitle')}
          action={
            cert.supersededById ? (
              <Button variant="ghost" leadingIcon={ArrowLeft} onClick={() => onOpen(cert.supersededById as string)} data-testid="cert-open-current">
                {t('detail.openCurrent')}
              </Button>
            ) : undefined
          }
        >
          {t('detail.oldVersionBody')}
        </InlineNotice>
        <Card variant="flat" className="flex flex-col gap-2">
          <KeyValue
            emptyText={t('fields.notSet')}
            rows={[
              { label: t('fields.number'), value: cert.number, numeric: true },
              { label: t('fields.title'), value: cert.title ?? '' },
              { label: t('fields.issuingAuthority'), value: cert.issuingAuthority ?? '' },
              { label: t('fields.placeOfIssue'), value: cert.placeOfIssue ?? '' },
              ...(showCourse
                ? [
                    { label: t('fields.trainingCentre'), value: cert.trainingCentre ?? '' },
                    { label: t('fields.courseStart'), value: formatDate(cert.courseStartDate), numeric: true },
                    { label: t('fields.courseEnd'), value: formatDate(cert.courseEndDate), numeric: true },
                  ]
                : []),
              { label: t('fields.issueDate'), value: formatDate(cert.issueDate), numeric: true },
              { label: t('fields.expiryDate'), value: cert.noExpiry ? t('list.noExpiry') : formatDate(cert.expiryDate), numeric: !cert.noExpiry },
              { label: t('fields.revalidation'), value: formatDate(cert.revalidationDate), numeric: true },
              { label: t('fields.grade'), value: cert.grade ?? '' },
              { label: t('detail.originalLocation'), value: t(`originalLocation.${cert.originalLocation}`) },
              { label: t('fields.notes'), value: cert.notes ?? '' },
            ]}
          />
        </Card>
        {scansLayout === 'panel' ? null : scans.count > 0 ? (
          <ScansSection label={entry.label} shareLabel={shareLabel} api={scans} readOnly />
        ) : (
          <p className="text-body text-text-muted">{t('detail.readOnlyNoScans')}</p>
        )}
        {historySection}
        {deleteButton}
        {deleteDialog}
      </PageContainer>
    )
  }

  const quickExpiry: DateQuick[] = (
    [
      [1, 'plus1y'],
      [2, 'plus2y'],
      [5, 'plus5y'],
      [10, 'plus10y'],
    ] as const
  ).map(([years, key]) => ({ label: t(`fields.${key}`), offset: { years, days: -1 }, from: cert.issueDate ?? today }))

  return (
    <div data-testid="cert-detail" data-cert-id={cert.id}>
      {scansLayout === 'pinned' ? <PinnedScanPreview label={entry.label} shareLabel={shareLabel} api={scans} /> : null}
      <PageContainer className="flex flex-col gap-4 medium:gap-5">
      {header}

      {/* The status is a placard and a sentence: it sits flat on the panel (soft-surface §5b), no raised card. */}
      <section aria-labelledby="cert-status-title" className="flex flex-col gap-4" data-testid="cert-status-card">
        <h3 id="cert-status-title" className="text-title font-strong text-text">
          {t('detail.status')}
        </h3>
        <div className="flex flex-col gap-2" data-testid="cert-status-block">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <CertificateStatusChip entry={entry} />
              <WorkflowTag workflow={cert.workflow} />
            </div>
            {renewUrgent ? (
              <Button variant="tonal" leadingIcon={RotateCw} onClick={() => setRenewOpen(true)} className="shrink-0" data-testid="cert-renew">
                {t('detail.renew')}
              </Button>
            ) : null}
          </div>
          <StatusExplain entry={entry} />
        </div>
        {contractIssue ? (
          <InlineNotice
            kind="warning"
            title={t('detail.nextContractTitle')}
            data-testid="cert-next-contract-issue"
            action={
              <Button variant="ghost" leadingIcon={ListChecks} onClick={() => void navigate('/me/certificates/next-contract')}>
                {t('detail.nextContractLink')}
              </Button>
            }
          >
            {t(`nextContract.${contractIssue.reason}`, { date: contractIssue.date })}
          </InlineNotice>
        ) : null}
        <WorkflowPicker value={cert.workflow} certId={cert.id} onSaved={onSaved} />
      </section>

      {scansLayout !== 'panel' ? (
        <section aria-labelledby="cert-scans-title" className="flex flex-col gap-2">
          <h3 id="cert-scans-title" className="text-title font-strong text-text">
            {t('detail.scans')}
          </h3>
          <ScansSection label={entry.label} shareLabel={shareLabel} api={scans} />
        </section>
      ) : null}

      <Card as="section" aria-labelledby="cert-details-title" className="flex flex-col gap-4">
        <CardHeader>
          <CardTitle id="cert-details-title" as="h3">
            {t('detail.details')}
          </CardTitle>
        </CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1" data-testid="cert-type-row">
          <div className="min-w-0">
            <p className="text-label font-strong text-text-muted">{t('fields.type')}</p>
            <p className="text-body break-words text-text">{entry.label}</p>
          </div>
          <Button variant="ghost" leadingIcon={Pencil} onClick={() => setTypeOpen(true)} className="-mr-3" data-testid="cert-change-type">
            {t('fields.changeType')}
          </Button>
        </div>
        <AutosaveField<string>
          label={t('fields.number')}
          hint={t('fields.numberHint')}
          required
          numeric
          autoComplete="off"
          initial={cert.number}
          parse={(raw) => {
            const v = raw.trim()
            if (!v) return { ok: false, error: 'required' }
            return v.length > 100 ? { ok: false, error: 'tooLong' } : { ok: true, value: v }
          }}
          formatError={textError}
          save={(number) => save({ number })}
          source="certificates.number"
          delay={autosaveDelay}
          data-testid="cert-field-number"
        />
        <AutosaveField<string | null>
          label={t('fields.title')}
          hint={t('fields.titleHint')}
          initial={cert.title ?? ''}
          parse={text}
          formatError={textError}
          save={(title) => save({ title })}
          source="certificates.title"
          delay={autosaveDelay}
          data-testid="cert-field-title"
        />
        <AutosaveField<string | null>
          label={t('fields.issuingAuthority')}
          hint={t('fields.issuingAuthorityHint')}
          initial={cert.issuingAuthority ?? ''}
          parse={text}
          formatError={textError}
          save={(issuingAuthority) => save({ issuingAuthority })}
          source="certificates.authority"
          delay={autosaveDelay}
          data-testid="cert-field-authority"
        />
        <AutosaveField<string | null>
          label={t('fields.placeOfIssue')}
          hint={t('fields.placeOfIssueHint')}
          initial={cert.placeOfIssue ?? ''}
          parse={text}
          formatError={textError}
          save={(placeOfIssue) => save({ placeOfIssue })}
          source="certificates.place"
          delay={autosaveDelay}
          data-testid="cert-field-place"
        />
        <AutosaveField<string | null>
          label={t('fields.grade')}
          hint={t('fields.gradeHint')}
          initial={cert.grade ?? ''}
          parse={text}
          formatError={textError}
          save={(grade) => save({ grade })}
          source="certificates.grade"
          delay={autosaveDelay}
          enterKeyHint="done"
          data-testid="cert-field-grade"
        />
      </Card>

      <Card as="section" aria-labelledby="cert-dates-title" className="flex flex-col gap-4">
        <CardHeader>
          <CardTitle id="cert-dates-title" as="h3">
            {t('detail.dates')}
          </CardTitle>
        </CardHeader>
        <SavedDate
          label={t('fields.issueDate')}
          value={cert.issueDate}
          required
          max={cert.noExpiry ? undefined : (cert.expiryDate ?? undefined)}
          quick={['today']}
          today={today}
          source="certificates.issueDate"
          onSave={(issueDate) => save({ issueDate })}
          testId="cert-field-issue"
        />
        <SavedDate
          label={t('fields.expiryDate')}
          hint={t('fields.fromIssueHint')}
          value={cert.noExpiry ? null : cert.expiryDate}
          noExpiry={cert.noExpiry}
          allowNoExpiry
          required
          min={cert.issueDate ?? undefined}
          quick={quickExpiry}
          today={today}
          source="certificates.expiryDate"
          onSave={(expiryDate, noExpiry) => save(noExpiry ? { noExpiry: true } : { expiryDate, noExpiry: false })}
          testId="cert-field-expiry"
        />
        {moreOpen ? (
          <SavedDate
            label={t('fields.revalidation')}
            hint={t('fields.revalidationHint')}
            value={cert.revalidationDate}
            clearable
            min={cert.issueDate ?? undefined}
            today={today}
            source="certificates.revalidation"
            onSave={(revalidationDate) => save({ revalidationDate })}
            testId="cert-field-revalidation"
          />
        ) : (
          <div>
            <Button variant="ghost" leadingIcon={ChevronDown} aria-expanded={false} onClick={() => setMoreOpen(true)} className="-ml-3" data-testid="cert-more-details">
              {t('detail.moreDetails')}
            </Button>
            <p className="text-label text-text-muted">{showCourse ? t('detail.moreDetailsCourseHint') : t('detail.moreDetailsHint')}</p>
          </div>
        )}
      </Card>

      {showCourse && moreOpen ? (
        <Card as="section" aria-labelledby="cert-course-title" className="flex flex-col gap-4" data-testid="cert-course">
          <CardHeader>
            <CardTitle id="cert-course-title" as="h3">
              {t('detail.course')}
            </CardTitle>
          </CardHeader>
          <AutosaveField<string | null>
            label={t('fields.trainingCentre')}
            initial={cert.trainingCentre ?? ''}
            parse={text}
            formatError={textError}
            save={(trainingCentre) => save({ trainingCentre })}
            source="certificates.centre"
            delay={autosaveDelay}
            enterKeyHint="done"
            data-testid="cert-field-centre"
          />
          <SavedDate
            label={t('fields.courseStart')}
            value={cert.courseStartDate}
            clearable
            max={cert.courseEndDate ?? undefined}
            today={today}
            source="certificates.courseStart"
            onSave={(courseStartDate) => save({ courseStartDate })}
            testId="cert-field-course-start"
          />
          <SavedDate
            label={t('fields.courseEnd')}
            value={cert.courseEndDate}
            clearable
            min={cert.courseStartDate ?? undefined}
            today={today}
            source="certificates.courseEnd"
            onSave={(courseEndDate) => save({ courseEndDate })}
            testId="cert-field-course-end"
          />
        </Card>
      ) : null}

      <Card as="section" aria-labelledby="cert-original-title" className="flex flex-col gap-3">
        <OriginalPicker cert={cert} save={save} delay={autosaveDelay} />
      </Card>

      <Card as="section" aria-label={t('fields.notes')}>
        <AutosaveNotes
          label={t('fields.notes')}
          initial={cert.notes ?? ''}
          save={(notes) => save({ notes })}
          source="certificates.notes"
          delay={autosaveDelay}
          tooLongText={t('fields.tooLong')}
          data-testid="cert-field-notes"
        />
      </Card>

      {historySection}

      {deleteButton}

      <TypePicker
        key={`type-${typeOpen}`}
        open={typeOpen}
        onClose={() => setTypeOpen(false)}
        value={{ typeKey: cert.typeKey, customType: cert.customType, category: cert.category }}
        onChoose={(choice) => {
          setTypeOpen(false)
          // A preset with a custom label left over would hide the preset's name: clear it.
          const patch = { typeKey: choice.typeKey, customType: choice.typeKey && getCertificatePreset(choice.typeKey) ? null : choice.customType, category: choice.category }
          save(patch).catch((err: unknown) => {
            reportError(err, { source: 'certificates.type' })
            toast({ message: t('detail.saveFailed'), kind: 'error' })
          })
        }}
      />
      <RenewSheet key={`renew-${renewOpen}`} open={renewOpen} entry={entry} today={today} onClose={() => setRenewOpen(false)} onRenewed={onRenewed} />
      {deleteDialog}
      </PageContainer>
    </div>
  )
}

/** "02 Jan 2020 to 01 Jan 2030": only the figures of the dates in the numeral face. */
function HistoryRange({ from, to }: { from: string; to: string | null }) {
  const { t } = useTranslation('certificates')
  const date = (text: string) => (text ? <Figures text={text} className="whitespace-nowrap" /> : <span>–</span>)
  return to === null ? (
    <FigureLine i18nKey="detail.historyRowNoExpiry" figure={date(from)} />
  ) : (
    <>
      {date(from)} {t('detail.historyTo')} {date(to)}
    </>
  )
}

interface SavedDateProps {
  label: string
  hint?: string
  value: Ymd | null
  noExpiry?: boolean
  allowNoExpiry?: boolean
  required?: boolean
  clearable?: boolean
  min?: Ymd
  max?: Ymd
  quick?: readonly DateQuick[]
  today: Ymd
  source: string
  onSave: (value: Ymd | null, noExpiry: boolean) => Promise<void>
  testId: string
}

/** A DateField that saves on each committed pick, with the autosave status beside its label. */
function SavedDate({ label, hint, value, noExpiry = false, allowNoExpiry, required, clearable, min, max, quick, today, source, onSave, testId }: SavedDateProps) {
  const { status, run, retry } = useImmediateSave(source)
  const [shown, setShown] = useState<{ value: Ymd | null; noExpiry: boolean }>({ value, noExpiry })
  return (
    <div data-testid={testId}>
      <DateField
        label={label}
        hint={hint}
        value={shown.value}
        noExpiry={shown.noExpiry}
        allowNoExpiry={allowNoExpiry}
        required={required}
        clearable={clearable}
        min={min}
        max={max}
        quick={quick}
        today={today}
        autosave={<AutosaveIndicator status={status} onRetry={retry} />}
        onChange={(next, change) => {
          const previous = shown
          setShown({ value: next, noExpiry: change.noExpiry })
          void run(() => onSave(next, change.noExpiry)).then((ok) => {
            if (!ok) setShown(previous)
          })
        }}
      />
    </div>
  )
}

function WorkflowPicker({ value, certId, onSaved }: { value: CertificateWorkflow; certId: string; onSaved: (cert: Certificate) => void }) {
  const { t } = useTranslation('certificates')
  const db = useDb()
  const { status, run, retry } = useImmediateSave('certificates.workflow')
  return (
    <div className="flex flex-col gap-1" data-testid="cert-workflow">
      <div className="flex min-h-5 items-end justify-between gap-3">
        <span id="cert-workflow-label" className="text-label font-strong text-text-muted">
          {t('detail.workflow')}
        </span>
        <AutosaveIndicator status={status} onRetry={retry} />
      </div>
      <PillGroup<CertificateWorkflow>
        labelledBy="cert-workflow-label"
        label={t('detail.workflow')}
        options={CERTIFICATE_WORKFLOWS.map((w) => ({ value: w, label: t(`workflowOption.${w}`), icon: WORKFLOW_ICONS[w] }))}
        value={value}
        onChange={(next) =>
          void run(async () => {
            onSaved(await setCertificateWorkflow(db, certId, next))
          })
        }
        testId="cert-workflow-pills"
      />
      <p className="text-label text-text-muted">{t('detail.workflowHint')}</p>
    </div>
  )
}

function OriginalPicker({ cert, save, delay }: { cert: Certificate; save: (patch: CertificatePatch) => Promise<void>; delay?: number }) {
  const { t } = useTranslation('certificates')
  const { status, run, retry } = useImmediateSave('certificates.original')
  return (
    <div className="flex flex-col gap-3" data-testid="cert-original">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <CardTitle id="cert-original-title" as="h3">
          {t('detail.originalLocation')}
        </CardTitle>
        <AutosaveIndicator status={status} onRetry={retry} />
      </div>
      <PillGroup<OriginalLocation>
        label={t('detail.originalLocation')}
        options={ORIGINAL_LOCATIONS.map((l) => ({ value: l, label: t(`originalLocation.${l}`) }))}
        value={cert.originalLocation}
        onChange={(originalLocation) => void run(() => save({ originalLocation }))}
        testId="cert-original-pills"
      />
      {cert.originalLocation === 'other' ? (
        <AutosaveField<string | null>
          label={t('fields.originalNote')}
          hint={t('fields.originalNoteHint')}
          initial={cert.originalLocationNote ?? ''}
          parse={readOptionalText(200)}
          formatError={() => t('fields.tooLong')}
          save={(originalLocationNote) => save({ originalLocationNote })}
          source="certificates.originalNote"
          delay={delay}
          enterKeyHint="done"
        />
      ) : null}
    </div>
  )
}
