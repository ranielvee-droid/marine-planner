import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { DetailTitle } from '@/app/shell/pageTitle'
import { requestAlertsReschedule } from '@/data/platform/alertsRescheduler'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { createShipCertificate } from '@/data/repositories'
import { Button, Card, DateField, InlineNotice, PageContainer, Segmented, SelectField, TextField, toast, type DateQuick } from '@/design/components'
import { Plus } from '@/design/icons'
import { getShipCertificatePreset, SHIP_CERTIFICATE_PRESETS } from '@/domain/shipPresets'
import { SURVEY_MODES, type ShipCertificate, type SurveyMode, type Ymd } from '@/domain/types'
import { ExpiryField, type ExpiryValue } from '@/features/certificates/fields'

const CUSTOM = '__custom'

export interface CreateCertProps {
  shipId: string
  today: Ymd
  /** Preset key to start with (`?type=`), e.g. from a deep link. */
  initialType?: string | null
  onCreated: (cert: ShipCertificate) => void
  onCancel: () => void
}

/**
 * Adding a ship certificate: a preset or a custom name, then the number, the issue date and the expiry
 * date (or "No expiry"). The survey arrangement starts from the preset and can be changed here or later.
 */
export function CreateCert({ shipId, today, initialType, onCreated, onCancel }: CreateCertProps) {
  const { t } = useTranslation('ship-checks')
  const { t: tAll } = useTranslation()
  const db = useDb()
  const start = getShipCertificatePreset(initialType)
  const [type, setType] = useState<string | null>(start ? start.key : null)
  const [customName, setCustomName] = useState('')
  const [number, setNumber] = useState('')
  const [authority, setAuthority] = useState('')
  const [issueDate, setIssueDate] = useState<Ymd | null>(null)
  const [expiry, setExpiry] = useState<ExpiryValue>({ value: null, noExpiry: start?.noExpiry ?? false })
  const [surveyMode, setSurveyMode] = useState<SurveyMode>(start?.surveyMode ?? 'none')
  const [intermediateYear, setIntermediateYear] = useState<2 | 3>(2)
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)

  const preset = type && type !== CUSTOM ? getShipCertificatePreset(type) : null
  const choose = (next: string): void => {
    setType(next)
    const p = getShipCertificatePreset(next)
    // The preset's defaults (survey arrangement, "No expiry") follow the choice; the user can still change them.
    setSurveyMode(p?.surveyMode ?? 'none')
    setIntermediateYear(p?.intermediateYear === 3 ? 3 : 2)
    setExpiry((prev) => ({ value: p?.noExpiry ? null : prev.value, noExpiry: p?.noExpiry ?? false }))
  }

  const errors = {
    type: !type ? t('certs.errors.typeRequired') : undefined,
    name: type === CUSTOM && !customName.trim() ? t('certs.errors.nameRequired') : undefined,
    number: !number.trim() ? t('certs.errors.numberRequired') : undefined,
    issue: !issueDate ? t('certs.errors.issueRequired') : undefined,
    expiry: !expiry.noExpiry && !expiry.value ? t('certs.errors.expiryRequired') : !expiry.noExpiry && issueDate && expiry.value && expiry.value < issueDate ? t('certs.errors.expiryBeforeIssue') : undefined,
  }
  const shown = (key: keyof typeof errors) => (tried ? errors[key] : undefined)

  const submit = async (): Promise<void> => {
    setTried(true)
    if (Object.values(errors).some(Boolean)) {
      void haptics.error()
      return
    }
    setSaving(true)
    try {
      const cert = await createShipCertificate(db, {
        shipId,
        typeKey: preset ? preset.key : null,
        customName: type === CUSTOM ? customName.trim() : null,
        number: number.trim(),
        issuingAuthority: authority.trim() || null,
        issueDate,
        expiryDate: expiry.noExpiry ? null : expiry.value,
        noExpiry: expiry.noExpiry,
        surveyMode,
        intermediateYear: surveyMode === 'annual_intermediate' ? intermediateYear : null,
      })
      requestAlertsReschedule(db)
      void haptics.success()
      toast({ message: t('certs.create.done'), kind: 'success' })
      onCreated(cert)
    } catch (err) {
      reportError(err, { source: 'shipCertificates.create' })
      void haptics.error()
      toast({ message: t('certs.create.failed'), kind: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const options = [
    ...SHIP_CERTIFICATE_PRESETS.map((p) => ({ value: p.key, label: tAll(p.labelKey) })),
    { value: CUSTOM, label: t('certs.create.custom') },
  ]
  const quickExpiry: DateQuick[] = ([1, 5] as const).map((years) => ({ label: t(`certs.fields.plus${years}y`), offset: { years, days: -1 }, from: issueDate ?? today }))

  return (
    <PageContainer className="flex flex-col gap-5" data-testid="ship-cert-create">
      <DetailTitle>{t('certs.create.title')}</DetailTitle>
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <Card as="section" aria-label={t('certs.create.whichTitle')} className="flex flex-col gap-4">
          <div data-testid="ship-cert-create-type">
            <SelectField
              label={t('certs.fields.type')}
              hint={t('certs.create.typeHint')}
              options={options}
              value={type}
              required
              error={shown('type')}
              placeholder={t('certs.create.typePlaceholder')}
              sheetTitle={t('certs.create.typeSheet')}
              onChange={choose}
            />
          </div>
          {type === CUSTOM ? (
            <TextField label={t('certs.fields.name')} value={customName} required error={shown('name')} onChange={(e) => setCustomName(e.target.value)} data-testid="ship-cert-create-name" />
          ) : null}
          <TextField label={t('certs.fields.number')} value={number} required numeric autoComplete="off" error={shown('number')} onChange={(e) => setNumber(e.target.value)} data-testid="ship-cert-create-number" />
          <TextField label={t('certs.fields.authority')} hint={t('certs.fields.authorityHint')} value={authority} onChange={(e) => setAuthority(e.target.value)} data-testid="ship-cert-create-authority" />
        </Card>

        <Card as="section" aria-label={t('certs.create.datesTitle')} className="flex flex-col gap-4">
          <div data-testid="ship-cert-create-issue">
            <DateField label={t('certs.fields.issueDate')} value={issueDate} required max={expiry.noExpiry ? today : (expiry.value ?? today)} today={today} quick={['today']} error={shown('issue')} onChange={(v) => setIssueDate(v)} />
          </div>
          <div data-testid="ship-cert-create-expiry">
            <ExpiryField value={expiry} onChange={setExpiry} min={issueDate ?? undefined} quick={quickExpiry} today={today} error={shown('expiry')} />
          </div>
        </Card>

        <Card as="section" aria-label={t('certs.survey.title')} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-label font-strong text-text-muted">{t('certs.survey.mode')}</span>
            <Segmented<SurveyMode> label={t('certs.survey.mode')} options={SURVEY_MODES.map((m) => ({ value: m, label: tAll(`shipregister:surveyModes.${m}`) }))} value={surveyMode} fullWidth onChange={setSurveyMode} />
            <p className="text-label text-text-muted">{preset ? t('certs.create.modeFromPreset') : t('certs.create.modeHint')}</p>
          </div>
          {surveyMode === 'annual_intermediate' ? (
            <div className="flex flex-col gap-1">
              <span className="text-label font-strong text-text-muted">{t('certs.survey.intermediateYear')}</span>
              <Segmented<'2' | '3'>
                label={t('certs.survey.intermediateYear')}
                options={(['2', '3'] as const).map((y) => ({ value: y, label: tAll('shipregister:surveyWindow.year', { index: Number(y) }) }))}
                value={intermediateYear === 3 ? '3' : '2'}
                onChange={(y) => setIntermediateYear(y === '3' ? 3 : 2)}
              />
            </div>
          ) : null}
          <InlineNotice kind="caution" compact>
            {tAll('shipregister:verifyNoteSurvey')}
          </InlineNotice>
        </Card>

        <div className="flex flex-col gap-3 medium:flex-row medium:items-center medium:justify-between">
          <Button type="button" variant="ghost" onClick={onCancel} className="order-2 medium:order-1 medium:-ml-3">
            {tAll('common:actions.cancel')}
          </Button>
          <Button type="submit" variant="primary" size="lg" leadingIcon={Plus} loading={saving} className="order-1 w-full medium:order-2 medium:w-auto" data-testid="ship-cert-create-submit">
            {t('certs.create.submit')}
          </Button>
        </div>
      </form>
    </PageContainer>
  )
}
