import { useTranslation } from 'react-i18next'

import { Segmented } from '@/design/components'
import type { Settings } from '@/domain/settings'

import { Field, SectionFrame, SegmentedFrame } from '../SectionFrame'
import { useSettingAutosave } from '../useSettingAutosave'

type Units = Settings['units']

/** The choices offered for each quantity (the settings schema allows exactly these). */
const UNIT_CHOICES: { [K in keyof Units]: readonly Units[K][] } = {
  distance: ['nm', 'km'],
  depth: ['m', 'ft'],
  speed: ['kn', 'km/h', 'm/s'],
  temperature: ['C', 'F'],
  pressure: ['hPa', 'mbar', 'inHg'],
}

const QUANTITIES = Object.keys(UNIT_CHOICES) as (keyof Units)[]

/** One Segmented per quantity, stored together in `settings.units`. */
export function UnitsSection({ delay = 0 }: { delay?: number }) {
  const { t } = useTranslation('settings')
  const { value, setValue, autosave } = useSettingAutosave('units', delay)
  return (
    <SectionFrame id="units" title={t('sections.units.title')} description={t('units.intro')} status={autosave.status} onRetry={() => void autosave.retry()}>
      {QUANTITIES.map((quantity) => (
        <Field key={quantity} label={t(`units.${quantity}`)}>
          <SegmentedFrame>
            <Segmented
              label={t(`units.${quantity}`)}
              options={UNIT_CHOICES[quantity].map((unit) => ({ value: unit, label: t(`units.values.${unit}`) }))}
              value={value[quantity]}
              onChange={(unit) => setValue((prev) => ({ ...prev, [quantity]: unit }))}
              fullWidth
            />
          </SegmentedFrame>
        </Field>
      ))}
    </SectionFrame>
  )
}
