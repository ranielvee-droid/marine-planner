import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { DetailTitle } from '@/app/shell/pageTitle'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { createCertificate } from '@/data/repositories'
import { Button, Card, DateField, PageContainer, TextField, toast } from '@/design/components'
import { cn } from '@/design/cn'
import { fieldBoxClass } from '@/design/components/styles'
import { ChevronDown, ICON_SIZES, ICON_STROKE, Plus, ScanLine, TriangleAlert } from '@/design/icons'
import { certificateTypeLabel, getCertificatePreset } from '@/domain/certificatePresets'
import type { Certificate, Ymd } from '@/domain/types'

import { requestAlertsReschedule } from './alerts'
import { type DraftErrors, numberError, validateDraft } from './draft'
import { ExpiryField } from './fields'
import { presetTypeLabel } from './model'
import { PinnedScanPreview } from './ScanPreviewPanel'
import { ScansSection } from './ScansSection'
import { type TypeChoice, TypePicker } from './TypePicker'
import type { PendingScansApi } from './usePendingScans'
import { useScanCapture } from './useScanCapture'

export interface CreateCertificateProps {
  personId: string
  today: Ymd
  /** Preset key to start with (`?type=passport`). */
  initialType?: string | null
  onCreated: (cert: Certificate) => void
  onCancel: () => void
  /** Scans taken before the record exists ("Add a scan first"); saved on it once created. */
  pending: PendingScansApi
  /** As on the detail: slots in the form, slots plus a pinned preview, or the third panel has them. */
  scansLayout: 'inline' | 'pinned' | 'panel'
}

/**
 * The short create step: the type (preset or own label), then the number, the date of issue and the
 * expiry date or "No expiry". "Add a scan first" lets the officer type while looking at the document
 * (pinned above the form on a medium tablet, in the third panel from 1400 dp). Once created the record
 * opens and every other field autosaves.
 */
export function CreateCertificate({ personId, today, initialType, onCreated, onCancel, pending, scansLayout }: CreateCertificateProps) {
  const { t } = useTranslation('certificates')
  const db = useDb()
  const preset = getCertificatePreset(initialType)
  const [type, setType] = useState<TypeChoice | null>(preset ? { typeKey: preset.key, customType: null, category: preset.category } : null)
  const [typeOpen, setTypeOpen] = useState(false)
  const [number, setNumber] = useState('')
  const [issueDate, setIssueDate] = useState<Ymd | null>(null)
  const [expiry, setExpiry] = useState<{ value: Ymd | null; noExpiry: boolean }>({ value: null, noExpiry: false })
  const [errors, setErrors] = useState<DraftErrors>({})
  const [busy, setBusy] = useState(false)

  const typeLabel = type ? certificateTypeLabel(type, (k) => t(k)) : null
  const shareLabel = type ? presetTypeLabel(type, (k) => t(k)) : t('types.custom')
  const capture = useScanCapture(pending)
  const hasScans = pending.count > 0 || Object.values(pending.scans).some((s) => s.busy || s.error)
  const scansSection = (
    <section aria-labelledby="cert-create-scans-title" className="flex flex-col gap-2">
      <h3 id="cert-create-scans-title" className="text-title font-strong text-text">
        {t('detail.scans')}
      </h3>
      <ScansSection label={typeLabel ?? t('create.title')} shareLabel={shareLabel} api={pending} />
    </section>
  )

  const submit = async (): Promise<void> => {
    const found = validateDraft({ typeKey: type?.typeKey ?? null, customType: type?.customType ?? null, number, issueDate, expiryDate: expiry.value, noExpiry: expiry.noExpiry })
    setErrors(found)
    if (Object.keys(found).length > 0 || !type) {
      void haptics.error()
      return
    }
    setBusy(true)
    try {
      const cert = await createCertificate(db, {
        personId,
        typeKey: type.typeKey,
        customType: type.customType,
        category: type.category,
        number: number.trim(),
        issueDate,
        ...(expiry.noExpiry ? { noExpiry: true } : { expiryDate: expiry.value }),
      })
      const failedScans = pending.count > 0 ? await pending.commit(cert.id) : 0
      void haptics.success()
      toast({ message: t('create.created', { label: typeLabel ?? '' }), kind: 'success' })
      if (failedScans > 0) toast({ message: t('create.scansFailed'), kind: 'error' })
      requestAlertsReschedule(db)
      onCreated(cert)
    } catch (err) {
      reportError(err, { source: 'certificates.create' })
      void haptics.error()
      toast({ message: t('create.failed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const quick = (
    [
      [1, 'plus1y'],
      [2, 'plus2y'],
      [5, 'plus5y'],
      [10, 'plus10y'],
    ] as const
  ).map(([years, key]) => ({ label: t(`fields.${key}`), offset: { years, days: -1 }, from: issueDate ?? today }))

  return (
    <div>
    {scansLayout === 'pinned' ? <PinnedScanPreview label={typeLabel ?? t('create.title')} shareLabel={shareLabel} api={pending} /> : null}
    <PageContainer>
    <form
      className="flex flex-col gap-4 medium:gap-5"
      data-testid="cert-create"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      {/* One large title: "New document" moves into the app bar on a single-pane phone (final review #2). */}
      <header className="flex flex-col gap-1">
        <DetailTitle data-testid="cert-create-title">{t('create.title')}</DetailTitle>
        <p className="max-w-[68ch] text-body text-text-muted">{t('create.intro')}</p>
      </header>
      {scansLayout === 'panel' ? null : hasScans ? (scansLayout === 'pinned' ? null : scansSection) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2" data-testid="cert-create-scan-first">
          <Button variant="tonal" leadingIcon={ScanLine} onClick={() => capture.start('front')}>
            {t('create.scanFirst')}
          </Button>
          <p className="min-w-[16ch] flex-1 text-label text-text-muted">{t('create.scanFirstHint')}</p>
        </div>
      )}
      <Card className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <span id="cert-create-type-label" className="text-label font-strong text-text-muted">
            {t('fields.type')}
            <span aria-hidden className="ml-0.5">
              *
            </span>
          </span>
          <button
            type="button"
            aria-labelledby="cert-create-type-label cert-create-type-value"
            aria-invalid={errors.type ? true : undefined}
            aria-describedby={errors.type ? 'cert-create-type-error' : undefined}
            onClick={() => setTypeOpen(true)}
            data-testid="cert-create-type"
            className={cn(fieldBoxClass({ error: Boolean(errors.type) }), 'cursor-pointer text-left text-body hover:bg-state-hover')}
          >
            <span id="cert-create-type-value" className={cn('min-w-0 flex-1 truncate', typeLabel ? 'text-text' : 'text-text-muted')}>
              {typeLabel ?? t('create.pickType')}
            </span>
            <ChevronDown aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text-muted" />
          </button>
          {errors.type ? (
            <p id="cert-create-type-error" role="alert" className="flex items-start gap-1.5 text-label font-strong text-status-overdue-fg">
              <TriangleAlert aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
              <span>{t(errors.type)}</span>
            </p>
          ) : (
            <p className="text-label text-text-muted">{t('fields.typeHint')}</p>
          )}
        </div>
        <TextField
          label={t('fields.number')}
          hint={t('fields.numberHint')}
          required
          numeric
          autoComplete="off"
          value={number}
          // Validates when the officer leaves the field (craft rule B7); Create reveals every message at once.
          validate={(value) => {
            const key = numberError(value)
            return key ? t(key) : null
          }}
          error={errors.number ? t(errors.number) : undefined}
          onChange={(e) => {
            setNumber(e.target.value)
            if (errors.number) setErrors((prev) => ({ ...prev, number: undefined }))
          }}
          enterKeyHint="done"
          data-testid="cert-create-number"
        />
        <div data-testid="cert-create-issue">
          <DateField
            label={t('fields.issueDate')}
            required
            value={issueDate}
            quick={['today']}
            today={today}
            max={expiry.noExpiry ? undefined : (expiry.value ?? undefined)}
            error={errors.issueDate ? t(errors.issueDate) : undefined}
            onChange={(value) => {
              setIssueDate(value)
              setErrors((prev) => ({ ...prev, issueDate: undefined }))
            }}
          />
        </div>
        <div data-testid="cert-create-expiry">
          <ExpiryField
            value={expiry}
            min={issueDate ?? undefined}
            quick={quick}
            today={today}
            error={errors.expiryDate ? t(errors.expiryDate) : undefined}
            onChange={(next) => {
              setExpiry(next)
              setErrors((prev) => ({ ...prev, expiryDate: undefined }))
            }}
          />
        </div>
      </Card>
      {/* Pinned above the form on a medium tablet: the slots (back, PDF, replace) follow the fields. */}
      {scansLayout === 'pinned' && hasScans ? scansSection : null}
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" disabled={busy} onClick={onCancel} data-testid="cert-create-cancel">
          {t('create.cancel')}
        </Button>
        <Button type="submit" variant="primary" size="lg" leadingIcon={Plus} loading={busy} busyLabel={t('create.busy')} data-testid="cert-create-submit">
          {t('create.submit')}
        </Button>
      </div>
      <TypePicker
        key={`type-${typeOpen}`}
        open={typeOpen}
        onClose={() => setTypeOpen(false)}
        value={type}
        onChoose={(choice) => {
          setType(choice)
          setTypeOpen(false)
          setErrors((prev) => ({ ...prev, type: undefined }))
        }}
      />
      {capture.element}
    </form>
    </PageContainer>
    </div>
  )
}
