import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { renewCertificate } from '@/data/repositories'
import { Button, DateField, Sheet, TextField, toast } from '@/design/components'
import { RotateCw } from '@/design/icons'
import { AppError } from '@/domain/errors'
import type { Certificate, Ymd } from '@/domain/types'

import { requestAlertsReschedule } from './alerts'
import { type DraftErrors, numberError, validateDraft } from './draft'
import { ExpiryField } from './fields'
import type { RegisterEntry } from './model'

export interface RenewSheetProps {
  open: boolean
  entry: RegisterEntry
  today: Ymd
  onClose: () => void
  onRenewed: (current: Certificate, previous: Certificate) => void
}

/**
 * Renew: the new version starts from the old one (type, number, authority, grade, where the original
 * is kept: `renewCertificate`); the officer enters the new number and dates here. The old one is kept
 * under Renewal history and stops raising alerts.
 */
export function RenewSheet({ open, entry, today, onClose, onRenewed }: RenewSheetProps) {
  const { t } = useTranslation('certificates')
  const db = useDb()
  const old = entry.cert
  const [number, setNumber] = useState(old.number)
  const [issueDate, setIssueDate] = useState<Ymd | null>(null)
  const [expiry, setExpiry] = useState<{ value: Ymd | null; noExpiry: boolean }>({ value: null, noExpiry: old.noExpiry })
  const [errors, setErrors] = useState<DraftErrors>({})
  const [busy, setBusy] = useState(false)

  const submit = async (): Promise<void> => {
    const draft = { typeKey: old.typeKey, customType: old.customType, number, issueDate, expiryDate: expiry.value, noExpiry: expiry.noExpiry }
    const found = validateDraft(draft)
    setErrors(found)
    if (Object.keys(found).length > 0) {
      void haptics.error()
      return
    }
    setBusy(true)
    try {
      const { current, previous } = await renewCertificate(db, old.id, {
        number: number.trim(),
        issueDate,
        ...(expiry.noExpiry ? { noExpiry: true } : { expiryDate: expiry.value, noExpiry: false }),
      })
      void haptics.success()
      toast({ message: t('renew.done', { label: entry.label }), kind: 'success' })
      requestAlertsReschedule(db)
      onRenewed(current, previous)
    } catch (err) {
      const conflict = err instanceof AppError && err.code === 'conflict'
      if (!conflict) reportError(err, { source: 'certificates.renew' })
      void haptics.error()
      toast({ message: conflict ? t('renew.alreadyRenewed') : t('renew.failed'), kind: 'error' })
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
    <Sheet
      open={open}
      onClose={onClose}
      title={t('renew.title', { label: entry.label })}
      description={t('renew.body')}
      actions={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button variant="primary" leadingIcon={RotateCw} loading={busy} busyLabel={t('renew.busy')} onClick={() => void submit()} data-testid="renew-submit">
            {t('renew.submit')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2" data-testid="renew-sheet">
        <TextField
          label={t('fields.number')}
          hint={t('fields.numberHint')}
          required
          numeric
          value={number}
          validate={(value) => {
            const key = numberError(value)
            return key ? t(key) : null
          }}
          error={errors.number ? t(errors.number) : undefined}
          onChange={(e) => {
            setNumber(e.target.value)
            if (errors.number) setErrors((prev) => ({ ...prev, number: undefined }))
          }}
          // The one typed field: Enter renews (craft rule B5); the dates are picked, not typed.
          enterKeyHint="done"
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
            e.preventDefault()
            if (!busy) void submit()
          }}
          data-testid="renew-number"
          autoComplete="off"
        />
        <div data-testid="renew-issue">
          <DateField
            label={t('fields.issueDate')}
            required
            value={issueDate}
            quick={['today']}
            today={today}
            max={expiry.value ?? undefined}
            error={errors.issueDate ? t(errors.issueDate) : undefined}
            onChange={(value) => {
              setIssueDate(value)
              setErrors((prev) => ({ ...prev, issueDate: undefined }))
            }}
          />
        </div>
        <div data-testid="renew-expiry">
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
      </div>
    </Sheet>
  )
}
