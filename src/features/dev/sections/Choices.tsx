import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Checkbox, PillGroup, RadioCardGroup, Segmented, SelectField, Slider, Toggle } from '@/design/components'
import { Calendar, CalendarDays, LayoutGrid } from '@/design/icons'

import { GallerySection, Specimen } from '../Specimen'

type Rank = 'master' | 'chiefOfficer' | 'secondOfficer' | 'thirdOfficer' | 'cadet'
type ShipType = 'bulk' | 'tanker' | 'container' | 'gas'
type Watch = 'w0408' | 'w0812' | 'w1204'

export function ChoicesSection() {
  const { t } = useTranslation('dev')
  const [rank, setRank] = useState<Rank | null>('thirdOfficer')
  const [rankEmpty, setRankEmpty] = useState<Rank | null>(null)
  const [shipType, setShipType] = useState<ShipType | null>(null)
  const [watch, setWatch] = useState<Watch>('w0812')
  const [units, setUnits] = useState<'nm' | 'km'>('nm')
  const [daily, setDaily] = useState(true)
  const [lock, setLock] = useState(false)
  const [lights, setLights] = useState(true)
  const [epirb, setEpirb] = useState(false)
  const [sart, setSart] = useState(true)
  const [iconView, setIconView] = useState<'day' | 'week' | 'month'>('week')
  const [pillType, setPillType] = useState<ShipType>('tanker')
  const [pillTypes, setPillTypes] = useState<ShipType[]>(['bulk', 'gas'])
  const [cardWatch, setCardWatch] = useState<Watch>('w0408')
  const [bearing, setBearing] = useState(45)
  const [segType, setSegType] = useState<ShipType>('container')

  const rankOptions = (['master', 'chiefOfficer', 'secondOfficer', 'thirdOfficer', 'cadet'] as const).map((value) => ({
    value,
    label: t(`kit.options.ranks.${value}`),
    description: value === 'thirdOfficer' ? t('kit.options.rankDescriptions.thirdOfficer') : undefined,
  }))
  const typeOptions = (['bulk', 'tanker', 'container', 'gas'] as const).map((value) => ({ value, label: t(`kit.options.shipTypes.${value}`) }))
  const watchOptions = (['w0408', 'w0812', 'w1204'] as const).map((value) => ({ value, label: t(`kit.options.watches.${value}`) }))
  const allChecks = [lights, epirb, sart]
  const allOn = allChecks.every(Boolean)
  const someOn = allChecks.some(Boolean)

  return (
    <GallerySection id="choices" title={t('kit.sections.choices')}>
      <Specimen label={`${t('kit.states.default')} / ${t('kit.states.selected')}`} stretch>
        <SelectField label={t('kit.fields.rank')} options={rankOptions} value={rank} onChange={setRank} />
        <SelectField label={t('kit.fields.rank')} options={rankOptions} value={rankEmpty} onChange={setRankEmpty} placeholder={t('kit.fields.rankPlaceholder')} />
      </Specimen>
      <Specimen label={`${t('kit.states.error')} / ${t('kit.states.disabled')}`} stretch>
        <SelectField label={t('kit.fields.shipType')} options={typeOptions} value={shipType} onChange={setShipType} placeholder={t('kit.fields.shipTypePlaceholder')} error={t('kit.fields.shipTypeError')} required />
        <SelectField label={t('kit.fields.shipType')} options={typeOptions} value="bulk" onChange={() => undefined} disabled hint={t('kit.fields.disabledHint')} />
      </Specimen>
      <Specimen label={`${t('kit.states.on')} / ${t('kit.states.off')} / ${t('kit.states.disabled')}`} stretch>
        <Toggle checked={daily} onChange={setDaily} label={t('kit.choices.dailyBackup')} description={t('kit.choices.dailyBackupDesc')} />
        <Toggle checked={lock} onChange={setLock} label={t('kit.choices.appLock')} description={t('kit.choices.appLockDesc')} />
        <Toggle checked={false} onChange={() => undefined} disabled label={t('kit.choices.encryption')} description={t('kit.choices.encryptionDesc')} />
      </Specimen>
      <Specimen label={`${t('kit.states.checked')} / ${t('kit.states.unchecked')} / ${t('kit.states.indeterminate')} / ${t('kit.states.error')}`} stretch>
        <Checkbox
          label={t('kit.choices.checkAll')}
          checked={allOn}
          indeterminate={someOn && !allOn}
          onChange={(on) => {
            setLights(on)
            setEpirb(on)
            setSart(on)
          }}
        />
        <Checkbox label={t('kit.choices.checkLights')} description={t('kit.choices.checkLightsDesc')} meta={lights ? t('kit.choices.doneAt') : undefined} checked={lights} onChange={setLights} />
        <Checkbox label={t('kit.choices.checkEpirb')} description={t('kit.choices.checkEpirbDesc')} checked={epirb} onChange={setEpirb} />
        <Checkbox label={t('kit.choices.checkSart')} description={t('kit.choices.checkSartDesc')} checked={sart} onChange={setSart} disabled />
        <Checkbox label={t('kit.choices.checkRequired')} checked={false} onChange={() => undefined} error={t('kit.choices.checkRequiredError')} />
      </Specimen>
      <Specimen label={`${t('kit.states.withLabels')} / ${t('kit.states.iconOnly')} / ${t('kit.states.disabled')}`} stretch>
        <Segmented label={t('kit.fields.watch')} options={watchOptions} value={watch} onChange={setWatch} />
        <Segmented
          label={t('kit.fields.view')}
          iconOnly
          options={[
            { value: 'day', label: t('kit.options.view.day'), icon: CalendarDays },
            { value: 'week', label: t('kit.options.view.week'), icon: LayoutGrid },
            { value: 'month', label: t('kit.options.view.month'), icon: Calendar },
          ]}
          value={iconView}
          onChange={setIconView}
        />
        <Segmented
          label={t('kit.fields.units')}
          disabled
          options={[
            { value: 'nm', label: t('kit.options.units.nm') },
            { value: 'km', label: t('kit.options.units.km') },
          ]}
          value={units}
          onChange={setUnits}
        />
      </Specimen>
      <Specimen label={`${t('kit.states.fullWidth')} (4)`} stretch>
        {/* Four long labels: a row when they fit, a 2 x 2 grid or a stacked list when they do not. */}
        <Segmented label={t('kit.fields.shipType')} options={typeOptions} value={segType} onChange={setSegType} fullWidth />
      </Specimen>
      <Specimen label={`${t('kit.states.selected')} / ${t('kit.states.default')}`} stretch>
        <PillGroup<ShipType> label={t('kit.fields.shipType')} options={typeOptions} value={pillType} onChange={setPillType} />
        <PillGroup<ShipType> multiple label={t('kit.fields.shipType')} options={typeOptions} value={pillTypes} onChange={setPillTypes} />
      </Specimen>
      <Specimen label={`${t('kit.fields.watch')}: ${t('kit.states.selected')} / ${t('kit.states.default')}`} stretch>
        <RadioCardGroup
          label={t('kit.fields.watch')}
          className="medium:grid-cols-3"
          options={watchOptions.map((option) => ({ value: option.value, title: option.label }))}
          value={cardWatch}
          onChange={setCardWatch}
        />
      </Specimen>
      <Specimen label={`Slider: ${t('kit.states.default')} / ${t('kit.states.disabled')}`} stretch>
        <Slider label={t('kit.fields.bearing')} min={-180} max={180} origin={0} ticks={[-90, 0, 90]} value={bearing} valueText={`${bearing}°`} onChange={setBearing} />
        <Slider label={t('kit.fields.bearing')} min={-180} max={180} value={bearing} valueText={`${bearing}°`} disabled onChange={setBearing} />
      </Specimen>
    </GallerySection>
  )
}
