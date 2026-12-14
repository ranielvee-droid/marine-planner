import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { DetailTitle } from '@/app/shell/pageTitle'
import { deleteShipCertificateAndFiles, getDefaultAttachmentStore } from '@/data/attachments'
import { requestAlertsReschedule } from '@/data/platform/alertsRescheduler'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { type ShipCertificatePatch, updateShipCertificate } from '@/data/repositories'
import { Button, Card, CardHeader, CardTitle, Dialog, PageContainer, StatusChip, toast, type DateQuick } from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { Trash2 } from '@/design/icons'
import { getShipCertificatePreset } from '@/domain/shipPresets'
import type { ShipCertificate, Ymd } from '@/domain/types'
import { readOptionalText } from '@/features/certificates/fieldUtils'
import { ScansSection } from '@/features/certificates/ScansSection'
import { AutosaveField } from '@/features/ship/AutosaveField'

import { WindowText } from './CertList'
import { CertNotes } from './CertNotes'
import { type ShipCertEntry, explainStatus, statusChip, windowLine } from './model'
import { SavedDate } from './SavedDate'
import { SurveyWindows } from './SurveyWindows'
import { useShipScans } from './useShipScans'

export interface CertDetailProps {
  entry: ShipCertEntry
  today: Ymd
  language: string
  onSaved: (cert: ShipCertificate) => void
  onDeleted: (cert: ShipCertificate) => void
  autosaveDelay?: number
}

/**
 * One ship certificate: status with its reason, the scans (ScanSlot and the viewer, hidden in Night until
 * asked), every field autosaved, the survey windows year by year, notes, and Delete at the bottom.
 */
export function CertDetail({ entry, today, language, onSaved, onDeleted, autosaveDelay }: CertDetailProps) {
  const { t } = useTranslation('ship-checks')
  const { t: tAll } = useTranslation()
  const db = useDb()
  const cert = entry.cert
  const scans = useShipScans(cert.id)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const T = (k: string, o?: Record<string, unknown>) => tAll(k, o ?? {})
  const chip = statusChip(entry.status, T)
  const date = (ymd: string) => formatYmdDisplay(ymd, language)
  const preset = getShipCertificatePreset(cert.typeKey)
  const shareLabel = preset ? tAll(preset.labelKey) : tAll('shipregister:certTypes.unknown')

  const save = useCallback(
    async (patch: ShipCertificatePatch): Promise<void> => {
      onSaved(await updateShipCertificate(db, cert.id, patch))
      requestAlertsReschedule(db)
    },
    [db, cert.id, onSaved],
  )

  const confirmDelete = async (): Promise<void> => {
    setDeleting(true)
    try {
      const result = await deleteShipCertificateAndFiles(db, getDefaultAttachmentStore(), cert.id)
      setDeleteOpen(false)
      void haptics.success()
      toast({ message: t('certs.delete.done', { label: entry.label }), kind: 'success' })
      if (result.failedFiles.length > 0) toast({ message: t('certs.delete.filesLeft'), kind: 'info' })
      requestAlertsReschedule(db)
      onDeleted(cert)
    } catch (err) {
      reportError(err, { source: 'shipCertificates.delete' })
      void haptics.error()
      toast({ message: t('certs.delete.failed'), kind: 'error' })
    } finally {
      setDeleting(false)
    }
  }

  const text = readOptionalText(200)
  const errorText = (code: string): string => t(`certs.errors.${code}`)
  const quickExpiry: DateQuick[] = ([1, 5] as const).map((years) => ({ label: t(`certs.fields.plus${years}y`), offset: { years, days: -1 }, from: cert.issueDate ?? today }))

  return (
    <PageContainer className="flex flex-col gap-5" data-testid="ship-cert-detail" data-cert-id={cert.id}>
      <DetailTitle>{entry.label}</DetailTitle>

      {/* One placard and one sentence: flat on the panel (soft-surface §5b), never a raised card. */}
      <section aria-labelledby="ship-cert-status-title" className="flex flex-col gap-3" data-testid="ship-cert-status">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <h3 id="ship-cert-status-title" className="text-title font-strong text-text">
            {t('certs.detail.status')}
          </h3>
          <StatusChip kind={chip.kind} label={chip.label} data-testid="ship-cert-detail-status" />
        </div>
        <p className="text-body text-text" data-testid="ship-cert-explain">
          {explainStatus(entry.status, T, date)}
        </p>
        {entry.window ? (
          <p className="text-body text-text-muted" data-testid="ship-cert-detail-window">
            <WindowText line={windowLine(entry.window)} language={language} />
          </p>
        ) : null}
      </section>

      <SurveyWindows cert={cert} windows={entry.windows} today={today} language={language} onSaved={onSaved} />

      <Card as="section" aria-labelledby="ship-cert-details-title" className="flex flex-col gap-4">
        <CardHeader>
          <CardTitle id="ship-cert-details-title" as="h3">
            {t('certs.detail.details')}
          </CardTitle>
        </CardHeader>
        {preset ? (
          <div className="min-w-0">
            <p className="text-label font-strong text-text-muted">{t('certs.fields.type')}</p>
            <p className="text-body text-text">{tAll(preset.labelKey)}</p>
          </div>
        ) : null}
        <AutosaveField<string | null>
          label={preset ? t('certs.fields.customNameOptional') : t('certs.fields.name')}
          hint={preset ? t('certs.fields.customNameHint') : undefined}
          required={!preset}
          initial={cert.customName ?? ''}
          parse={(raw) => {
            const parsed = text(raw)
            if (parsed.ok && parsed.value === null && !preset) return { ok: false, error: 'nameRequired' }
            return parsed
          }}
          formatError={errorText}
          save={(customName) => save({ customName })}
          source="shipCertificates.name"
          delay={autosaveDelay}
          data-testid="ship-cert-field-name"
        />
        <AutosaveField<string>
          label={t('certs.fields.number')}
          required
          numeric
          autoComplete="off"
          initial={cert.number}
          parse={(raw) => {
            const v = raw.trim()
            if (!v) return { ok: false, error: 'numberRequired' }
            return v.length > 100 ? { ok: false, error: 'tooLong' } : { ok: true, value: v }
          }}
          formatError={errorText}
          save={(number) => save({ number })}
          source="shipCertificates.number"
          delay={autosaveDelay}
          data-testid="ship-cert-field-number"
        />
        <AutosaveField<string | null>
          label={t('certs.fields.authority')}
          hint={t('certs.fields.authorityHint')}
          initial={cert.issuingAuthority ?? ''}
          parse={text}
          formatError={errorText}
          save={(issuingAuthority) => save({ issuingAuthority })}
          source="shipCertificates.authority"
          delay={autosaveDelay}
          enterKeyHint="done"
          data-testid="ship-cert-field-authority"
        />
        <SavedDate
          label={t('certs.fields.issueDate')}
          value={cert.issueDate}
          required
          max={cert.noExpiry ? undefined : (cert.expiryDate ?? undefined)}
          quick={['today']}
          today={today}
          source="shipCertificates.issueDate"
          onSave={(issueDate) => save({ issueDate })}
          testId="ship-cert-field-issue"
        />
        <SavedDate
          label={t('certs.fields.expiryDate')}
          hint={t('certs.fields.expiryHint')}
          value={cert.noExpiry ? null : cert.expiryDate}
          noExpiry={cert.noExpiry}
          allowNoExpiry
          required
          min={cert.issueDate ?? undefined}
          quick={quickExpiry}
          today={today}
          source="shipCertificates.expiryDate"
          onSave={(expiryDate, noExpiry) => save(noExpiry ? { noExpiry: true } : { expiryDate, noExpiry: false })}
          testId="ship-cert-field-expiry"
        />
      </Card>


      <section aria-labelledby="ship-cert-scans-title" className="flex flex-col gap-2">
        <h3 id="ship-cert-scans-title" className="text-title font-strong text-text">
          {t('certs.detail.scans')}
        </h3>
        <ScansSection label={entry.label} shareLabel={shareLabel} api={scans} />
      </section>

      <Card as="section" aria-label={t('certs.fields.notes')}>
        <CertNotes label={t('certs.fields.notes')} initial={cert.notes ?? ''} save={(notes) => save({ notes })} delay={autosaveDelay} tooLongText={t('certs.errors.tooLong')} />
      </Card>

      <div className="border-t border-divider pt-4">
        <Button variant="danger-ghost" leadingIcon={Trash2} onClick={() => setDeleteOpen(true)} className="-ml-3" data-testid="ship-cert-delete">
          {t('certs.delete.action')}
        </Button>
      </div>
      <Dialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        role="alertdialog"
        title={t('certs.delete.title', { label: entry.label })}
        description={scans.count > 0 ? t('certs.delete.bodyScans', { count: scans.count }) : t('certs.delete.body')}
        actions={
          <>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              {tAll('common:actions.cancel')}
            </Button>
            <Button variant="danger" leadingIcon={Trash2} loading={deleting} onClick={() => void confirmDelete()} data-testid="ship-cert-delete-confirm">
              {t('certs.delete.action')}
            </Button>
          </>
        }
      />
    </PageContainer>
  )
}
