import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { createCertificate } from '@/data/repositories'
import { Button, Card, DateField, TextField, toast } from '@/design/components'
import { cn } from '@/design/cn'
import { ChevronDown, ICON_SIZES, ICON_STROKE, Plus, TriangleAlert } from '@/design/icons'
import { certificateTypeLabel, getCertificatePreset } from '@/domain/certificatePresets'
import type { Certificate, Ymd } from '@/domain/types'

import { requestAlertsReschedule } from './alerts'
import { type DraftErrors, validateDraft } from './draft'
import { type TypeChoice, TypePicker } from './TypePicker'

export interface CreateCertificateProps {
  personId: string
  today: Ymd
  /** Preset key to start with (`?type=passport`). */
  initialType?: string | null
  onCreated: (cert: Certificate) => void
  onCancel: () => void
}

/**
 * The short create step: the type (preset or own label), then the number, the date of issue and the
 * expiry date or "No expiry". Once created the record opens and every other field autosaves.
 */
export function CreateCertificate({ personId, today, initialType, onCreated, onCancel }: CreateCertificateProps) {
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
      void haptics.success()
      toast({ message: t('create.created', { label: typeLabel ?? '' }), kind: 'success' })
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
    <form
      className="flex flex-col gap-4 p-4 medium:gap-5 medium:p-6"
      data-testid="cert-create"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <header className="flex flex-col gap-1">
        <h2 className="text-headline font-strong text-text">{t('create.title')}</h2>
        <p className="text-body text-text-muted">{t('create.intro')}</p>
      </header>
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
            className={cn(
              'flex h-14 min-h-14 w-full cursor-pointer items-center gap-2 rounded-field border-2 bg-surface px-4 text-left text-body transition-colors duration-(--duration-1) ease-out hover:bg-state-hover',
              errors.type ? 'border-status-overdue-border' : 'border-border-strong',
            )}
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
          <DateField
            label={t('fields.expiryDate')}
            hint={t('fields.fromIssueHint')}
            required
            allowNoExpiry
            value={expiry.value}
            noExpiry={expiry.noExpiry}
            min={issueDate ?? undefined}
            quick={quick}
            today={today}
            error={errors.expiryDate ? t(errors.expiryDate) : undefined}
            onChange={(value, change) => {
              setExpiry({ value, noExpiry: change.noExpiry })
              setErrors((prev) => ({ ...prev, expiryDate: undefined }))
            }}
          />
        </div>
      </Card>
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={onCancel} data-testid="cert-create-cancel">
          {t('create.cancel')}
        </Button>
        <Button type="submit" variant="primary" size="lg" leadingIcon={Plus} loading={busy} data-testid="cert-create-submit">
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
    </form>
  )
}
