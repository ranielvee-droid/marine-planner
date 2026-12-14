import { useTranslation } from 'react-i18next'

import type { ParseError } from './parse'

/** Which field a parse error belongs to: the message names the field's own fix. */
export type FieldKind = 'lat' | 'lon' | 'alt' | 'clock' | 'zd' | 'chrono' | 'dut1' | 'hoe' | 'ie' | 'temp' | 'pressure' | 'bearing' | 'variation' | 'course' | 'speed'

/** Sentences that name the problem and the fix (DESIGN.md state grammar: error). */
export function useFieldError(): (field: FieldKind, error: ParseError) => string | null {
  const { t } = useTranslation('navigation')
  return (field, error) => {
    if (error === 'empty') return null
    if (error === 'minutes') return t('errors.minutes')
    if (error === 'seconds') return t('errors.seconds')
    switch (field) {
      case 'lat':
        return error === 'range' ? t('errors.latRange') : t('errors.latFormat')
      case 'lon':
        return error === 'range' ? t('errors.lonRange') : t('errors.lonFormat')
      case 'alt':
        return error === 'range' ? t('errors.altRange') : t('errors.altFormat')
      case 'clock':
        return error === 'range' ? t('errors.clockRange') : t('errors.clockFormat')
      case 'zd':
        return error === 'range' ? t('errors.zdRange') : t('errors.zdFormat')
      case 'chrono':
        return t('errors.chronoFormat')
      case 'dut1':
        return t('errors.dut1Range')
      case 'hoe':
        return error === 'range' ? t('errors.hoeRange') : t('errors.numberFormat')
      case 'ie':
        return error === 'range' ? t('errors.ieRange') : t('errors.ieFormat')
      case 'temp':
        return error === 'range' ? t('errors.tempRange') : t('errors.numberFormat')
      case 'pressure':
        return error === 'range' ? t('errors.pressureRange') : t('errors.numberFormat')
      case 'bearing':
        return error === 'range' ? t('errors.bearingRange') : t('errors.bearingFormat')
      case 'variation':
        return t('errors.variationFormat')
      case 'course':
        return error === 'range' ? t('errors.bearingRange') : t('errors.bearingFormat')
      case 'speed':
        return error === 'range' ? t('errors.speedRange') : t('errors.numberFormat')
    }
  }
}
