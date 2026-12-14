import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { requestAlertsReschedule } from '@/data/platform/alertsRescheduler'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { createLsaItem, presetDueDrafts, type LsaItemWithDues } from '@/data/repositories'
import { Button, Card, DateField, FilterPill, NumberField, PageContainer, Segmented, TextField, toast } from '@/design/components'
import { ArrowLeft, Pencil, Plus } from '@/design/icons'
import { getLsaPreset, type LsaPreset } from '@/domain/shipPresets'
import type { LsaCategory, Ymd } from '@/domain/types'
import { DetailTitle } from '@/app/shell/pageTitle'

import { dueName, dueScheduleText, presetSummary } from '../register/labels'
import { VerifyNote } from '../register/parts'
import { TypePicker } from './TypePicker'

export interface CreateEquipmentProps {
  shipId: string
  today: Ymd
  /** Locations already used on this ship (recognition over recall). */
  locations: readonly string[]
  /** `?preset=<preset key>` preselects the type. */
  initialType?: string | null
  onCreated: (entry: LsaItemWithDues) => void
  onCancel: () => void
}

type Choice = { kind: 'preset'; preset: LsaPreset } | { kind: 'custom'; category: LsaCategory }

/**
 * Add equipment in two steps: pick the type (grouped presets, or a custom type), then where it is, how
 * many, the serial, and the preset's tracked dates already filled in (intervals marked "verify").
 */
export function CreateEquipment({ shipId, today, locations, initialType, onCreated, onCancel }: CreateEquipmentProps) {
  const { t } = useTranslation('ship-equipment')
  const tAll = (key: string, options?: Record<string, unknown>): string => t(key, options ?? {})
  const db = useDb()
  const initialPreset = getLsaPreset(initialType)
  const [choice, setChoice] = useState<Choice | null>(initialPreset ? { kind: 'preset', preset: initialPreset } : null)
  const [customType, setCustomType] = useState('')
  const [location, setLocation] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [serial, setSerial] = useState('')
  const [dates, setDates] = useState<Record<number, Ymd | null>>({})
  const [errors, setErrors] = useState<{ type?: string; location?: string; quantity?: string }>({})
  const [busy, setBusy] = useState(false)

  const preset = choice?.kind === 'preset' ? choice.preset : null
  const drafts = preset ? presetDueDrafts(preset.key) : []

  const submit = async (): Promise<void> => {
    if (!choice) return
    const next: typeof errors = {}
    if (choice.kind === 'custom' && !customType.trim()) next.type = t('create.typeRequired')
    if (!location.trim()) next.location = t('create.locationRequired')
    const q = Number(quantity.trim())
    if (!Number.isInteger(q) || q < 1 || q > 100_000) next.quantity = t('create.quantityInvalid')
    setErrors(next)
    if (next.type || next.location || next.quantity) return
    setBusy(true)
    try {
      const created = await createLsaItem(
        db,
        {
          shipId,
          typeKey: preset?.key ?? null,
          customType: choice.kind === 'custom' ? customType.trim() : null,
          category: choice.kind === 'custom' ? choice.category : undefined,
          location: location.trim(),
          quantity: q,
          serialNumber: serial.trim() || null,
        },
        {
          dues: drafts.map((draft, index) => {
            const date = dates[index] ?? null
            return draft.mode === 'expiry' ? { ...draft, expiryDate: date } : { ...draft, lastDoneDate: date }
          }),
        },
      )
      void haptics.success()
      toast({ message: t('create.done', { label: created.item.customType ?? (preset ? t(preset.labelKey) : '') }), kind: 'success' })
      requestAlertsReschedule(db)
      onCreated(created)
    } catch (err) {
      reportError(err, { source: 'ship.equipment.create' })
      void haptics.error()
      toast({ message: t('create.failed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  if (!choice) {
    return (
      <PageContainer className="flex flex-col gap-4" data-testid="equipment-create" data-step="type">
        <DetailTitle>{t('create.title')}</DetailTitle>
        <p className="text-body text-text-muted">{t('create.pickType')}</p>
        <TypePicker onPick={(p) => setChoice({ kind: 'preset', preset: p })} onCustom={(category) => setChoice({ kind: 'custom', category })} />
        <div>
          <Button variant="ghost" leadingIcon={ArrowLeft} onClick={onCancel} className="-ml-3">
            {t('create.cancel')}
          </Button>
        </div>
      </PageContainer>
    )
  }

  return (
    <PageContainer className="flex flex-col gap-4 medium:gap-5" data-testid="equipment-create" data-step="details">
      <DetailTitle>{t('create.title')}</DetailTitle>
      <form
        noValidate
        className="flex flex-col gap-4 medium:gap-5"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <Card as="section" aria-labelledby="create-type-title" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <div className="min-w-0">
              <h3 id="create-type-title" className="text-label font-strong text-text-muted">
                {t('create.type')}
              </h3>
              <p className="text-body-lg font-strong break-words text-text" data-testid="create-type-label">
                {preset ? t(preset.labelKey) : t('types.customTitle')}
              </p>
              {preset ? <p className="text-label text-text-muted">{presetSummary(preset, tAll)}</p> : null}
            </div>
            <Button variant="ghost" leadingIcon={Pencil} onClick={() => setChoice(null)} className="-mr-3" data-testid="create-change-type">
              {t('create.changeType')}
            </Button>
          </div>
          {choice.kind === 'custom' ? (
            <>
              <TextField label={t('create.customType')} hint={t('create.customTypeHint')} required value={customType} error={errors.type} autoComplete="off" onChange={(e) => setCustomType(e.target.value)} data-testid="create-custom-type" />
              <Segmented<LsaCategory>
                label={t('create.category')}
                fullWidth
                options={[
                  { value: 'lsa', label: t('shipregister:categoryShort.lsa') },
                  { value: 'ffa', label: t('shipregister:categoryShort.ffa') },
                ]}
                value={choice.category}
                onChange={(category) => setChoice({ kind: 'custom', category })}
              />
            </>
          ) : null}
          <div className="flex flex-col gap-2">
            <TextField
              label={t('create.location')}
              hint={t('create.locationHint')}
              required
              value={location}
              error={errors.location}
              autoComplete="off"
              onChange={(e) => {
                setLocation(e.target.value)
                setErrors((x) => ({ ...x, location: undefined }))
              }}
              data-testid="create-location"
            />
            {locations.length > 0 ? (
              <div className="flex flex-wrap gap-2" role="group" aria-label={t('create.recentLocations')}>
                {locations.slice(0, 12).map((loc) => (
                  <FilterPill key={loc} label={loc} selected={location.trim() === loc} onClick={() => setLocation(loc)} />
                ))}
              </div>
            ) : null}
          </div>
          <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
            <NumberField label={t('create.quantity')} mode="numeric" value={quantity} error={errors.quantity} onChange={(e) => setQuantity(e.target.value)} data-testid="create-quantity" />
            <TextField label={t('create.serial')} numeric autoComplete="off" value={serial} onChange={(e) => setSerial(e.target.value)} data-testid="create-serial" />
          </div>
        </Card>

        {drafts.length > 0 ? (
          <Card as="section" aria-labelledby="create-dates-title" className="flex flex-col gap-4">
            <div>
              <h3 id="create-dates-title" className="text-title font-strong text-text">
                {t('create.dates')}
              </h3>
              <p className="mt-1 text-body text-text-muted">{t('create.datesHint')}</p>
            </div>
            {drafts.map((draft, index) => {
              const name = dueName({ kind: draft.kind, customLabel: null }, tAll)
              return (
                <div key={`${draft.kind}-${index}`} data-testid={`create-due-${draft.kind}`}>
                  <DateField
                    label={draft.mode === 'expiry' ? t('create.expiryOf', { name }) : draft.kind === 'hru_expiry' ? t('create.fittedOf', { name: t('ship-equipment:subject.hru') }) : t('create.lastDoneOf', { name })}
                    hint={draft.mode === 'interval' ? dueScheduleText({ mode: 'interval', intervalMonths: draft.intervalMonths ?? null }, tAll) : undefined}
                    value={dates[index] ?? null}
                    today={today}
                    max={draft.mode === 'interval' ? today : undefined}
                    clearable
                    onChange={(value) => setDates((d) => ({ ...d, [index]: value }))}
                  />
                </div>
              )
            })}
            <VerifyNote />
          </Card>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="ghost" onClick={onCancel}>
            {t('create.cancel')}
          </Button>
          <Button type="submit" variant="primary" size="lg" leadingIcon={Plus} loading={busy} data-testid="create-submit">
            {t('create.submit')}
          </Button>
        </div>
      </form>
    </PageContainer>
  )
}
