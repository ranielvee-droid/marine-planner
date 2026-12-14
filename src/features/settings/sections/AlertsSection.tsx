import { useTranslation } from 'react-i18next'

import { Card, InlineNotice, SettingRow } from '@/design/components'
import { ShipAlertsSettings } from '@/features/ship/ShipAlertsSettings'

import { ChoiceChips } from '../ChoiceChips'
import { Field, SectionFrame } from '../SectionFrame'
import { useSettingAutosave } from '../useSettingAutosave'

const ALERT_MONTHS = [6, 3, 1] as const

/**
 * Due windows of personal documents (6 / 3 / 1 months, any combination) and "alert on the day"; then
 * the ship's own group (equipment, ship certificates, survey windows and their "due soon" windows).
 */
export function AlertsSection({ delay = 0 }: { delay?: number }) {
  const { t } = useTranslation('settings')
  const { value, setValue, autosave } = useSettingAutosave('alerts', delay)
  return (
    <SectionFrame id="alerts" title={t('sections.alerts.title')} status={autosave.status} onRetry={() => void autosave.retry()}>
      <Field label={<span id="alerts-months-label">{t('alerts.monthsLabel')}</span>} hint={value.monthsBefore.length === 0 ? t('alerts.noneNote') : t('alerts.monthsHint')}>
        <ChoiceChips
          multiple
          label={t('alerts.monthsLabel')}
          labelledBy="alerts-months-label"
          testId="alert-months"
          options={ALERT_MONTHS.map((n) => ({ value: String(n), label: t('alerts.months', { count: n }) }))}
          value={value.monthsBefore.map(String)}
          onChange={(next) =>
            setValue((prev) => ({
              ...prev,
              monthsBefore: next
                .map(Number)
                .filter((n) => Number.isInteger(n))
                .sort((a, b) => b - a),
            }))
          }
        />
      </Field>
      <Card padding="none">
        <SettingRow
          title={t('alerts.onDay')}
          description={t('alerts.onDayDescription')}
          toggle={{ checked: value.onDay, onChange: (onDay) => setValue((prev) => ({ ...prev, onDay })) }}
          data-testid="alerts-on-day"
        />
      </Card>
      <InlineNotice kind="info">{t('alerts.phase2')}</InlineNotice>
      <ShipAlertsSettings delay={delay} />
    </SectionFrame>
  )
}
