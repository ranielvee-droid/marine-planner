import { useTranslation } from 'react-i18next'

import { SelectField, TextField } from '@/design/components'
import { CircleCheck, ICON_SIZES, ICON_STROKE, Info } from '@/design/icons'
import { normalizeImo } from '@/lib/text'

import { SHIP_TYPES, imoProblem, type ShipTypeValue } from '../model'
import { StepHeader } from '../parts'
import { FIELD_ATTR } from '../stepProps'
import type { StepProps } from '../stepProps'

export function ShipStep({ draft, update, errorFor, touch, headingId }: StepProps) {
  const { t } = useTranslation('onboarding')
  const ship = draft.ship
  const set = (patch: Partial<typeof ship>): void => update((d) => ({ ...d, ship: { ...d.ship, ...patch } }))

  // The check digit is judged as soon as seven digits are in, without waiting for blur.
  const imoComplete = normalizeImo(ship.imo) !== null
  const imoError = errorFor('imo') ?? (imoComplete && imoProblem(ship.imo) ? t(`errors.${imoProblem(ship.imo)}`) : undefined)
  const imoOk = imoComplete && imoProblem(ship.imo) === null

  return (
    <div className="flex flex-col gap-6">
      <StepHeader id={headingId} title={t('ship.title')} intro={t('ship.intro')} />
      <TextField
        {...FIELD_ATTR}
        label={t('ship.name')}
        required
        value={ship.name}
        onChange={(e) => set({ name: e.target.value })}
        onBlur={() => touch('name')}
        error={errorFor('name')}
        autoCapitalize="characters"
        autoComplete="off"
        enterKeyHint="next"
        maxLength={200}
      />
      <div className="grid gap-6 @lg:grid-cols-2">
        <TextField
          {...FIELD_ATTR}
          label={t('ship.imo')}
          hint={
            imoOk ? (
              <span className="inline-flex items-center gap-1.5 font-strong text-status-ok-fg">
                <CircleCheck aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} />
                {t('ship.imoValid')}
              </span>
            ) : (
              t('ship.imoHint')
            )
          }
          value={ship.imo}
          onChange={(e) => set({ imo: e.target.value })}
          onBlur={() => touch('imo')}
          error={imoError}
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          numeric
          prefix={t('ship.imoPrefix')}
          enterKeyHint="next"
          maxLength={20}
        />
        <TextField
          {...FIELD_ATTR}
          label={t('ship.mmsi')}
          hint={t('ship.mmsiHint')}
          value={ship.mmsi}
          onChange={(e) => set({ mmsi: e.target.value })}
          onBlur={() => touch('mmsi')}
          error={errorFor('mmsi')}
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          numeric
          enterKeyHint="next"
          maxLength={20}
        />
      </div>
      <p className="flex max-w-[68ch] items-start gap-2 text-label text-text-muted">
        <Info aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="mt-0 shrink-0" />
        <span>{t('ship.idHint')}</span>
      </p>
      <div className="grid gap-6 @lg:grid-cols-2">
        <TextField
          {...FIELD_ATTR}
          label={t('ship.callSign')}
          hint={t('ship.callSignHint')}
          value={ship.callSign}
          onChange={(e) => set({ callSign: e.target.value.toUpperCase() })}
          onBlur={() => touch('callSign')}
          error={errorFor('callSign')}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="next"
          maxLength={20}
        />
        <TextField
          {...FIELD_ATTR}
          label={t('ship.flag')}
          hint={t('ship.flagHint')}
          value={ship.flag}
          onChange={(e) => set({ flag: e.target.value })}
          onBlur={() => touch('flag')}
          error={errorFor('flag')}
          autoCapitalize="words"
          enterKeyHint="done"
          maxLength={100}
        />
      </div>
      <SelectField<ShipTypeValue>
        label={t('ship.shipType')}
        placeholder={t('ship.shipTypePlaceholder')}
        value={ship.shipType === '' ? null : ship.shipType}
        onChange={(shipType) => set({ shipType })}
        options={SHIP_TYPES.map((type) => ({ value: type.value, label: t(`ship.types.${type.key}`) }))}
      />
    </div>
  )
}
