import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSettings } from '@/app/providers'
import { useAutosave } from '@/data/autosave'
import { Button, Card, InlineNotice, PillGroup, SettingRow } from '@/design/components'
import { RotateCcw } from '@/design/icons'
import { SHIP_LONG_WINDOW_CHOICES, SHIP_SHORT_WINDOW_CHOICES } from '@/domain/shipDue'
import type { SettingValue } from '@/domain/settings'

type ShipAlerts = SettingValue<'shipAlerts'>

/**
 * Settings › Alerts, "Ship equipment and certificates" (lead decision 9): the three alert switches and the
 * ship's own "due soon" windows, 1 to 3 months for services every 12 months or less and 1 to 6 months for
 * everything longer, each marked "verify against your PMS". One settings block; saves on every change.
 */
export function ShipAlertsSettings({ delay = 0 }: { delay?: number }) {
  const { t } = useTranslation('ship-equipment')
  const { settings, setSetting } = useSettings()
  const [value, setValue] = useState<ShipAlerts>(settings.shipAlerts)
  const save = useCallback(async (next: ShipAlerts) => {
    await setSetting('shipAlerts', next)
  }, [setSetting])
  const { status, retry } = useAutosave({ value, save, delay })
  const set = (patch: Partial<ShipAlerts>): void => setValue((prev) => ({ ...prev, ...patch }))
  const setWindow = (patch: Partial<ShipAlerts['dueSoon']>): void => setValue((prev) => ({ ...prev, dueSoon: { ...prev.dueSoon, ...patch } }))

  return (
    <section aria-labelledby="ship-alerts-title" className="flex flex-col gap-2" data-testid="settings-ship-alerts">
      <h3 id="ship-alerts-title" className="px-1 text-label font-strong text-text-muted">
        {t('settings.title')}
      </h3>
      {status === 'error' ? (
        <InlineNotice
          kind="error"
          action={
            <Button variant="ghost" leadingIcon={RotateCcw} onClick={() => void retry()}>
              {t('retry')}
            </Button>
          }
        >
          {t('detail.saveFailed')}
        </InlineNotice>
      ) : null}
      <Card padding="none">
        <SettingRow title={t('settings.equipment')} description={t('settings.equipmentHint')} toggle={{ checked: value.equipment, onChange: (equipment) => set({ equipment }) }} data-testid="ship-alerts-equipment" />
        <SettingRow
          title={t('settings.certificates')}
          description={t('settings.certificatesHint')}
          toggle={{ checked: value.certificates, onChange: (certificates) => set({ certificates }) }}
          data-testid="ship-alerts-certificates"
        />
        <SettingRow
          title={t('settings.surveyWindows')}
          description={t('settings.surveyWindowsHint')}
          toggle={{ checked: value.surveyWindows, onChange: (surveyWindows) => set({ surveyWindows }) }}
          data-testid="ship-alerts-survey"
        />
        <WindowRow
          id="ship-short-window"
          title={t('settings.shortWindow')}
          hint={t('settings.shortWindowHint')}
          choices={SHIP_SHORT_WINDOW_CHOICES}
          value={value.dueSoon.shortIntervalMonths}
          onChange={(shortIntervalMonths) => setWindow({ shortIntervalMonths })}
        />
        <WindowRow
          id="ship-long-window"
          title={t('settings.longWindow')}
          hint={t('settings.longWindowHint')}
          choices={SHIP_LONG_WINDOW_CHOICES}
          value={value.dueSoon.longMonths}
          onChange={(longMonths) => setWindow({ longMonths })}
        />
      </Card>
      <p className="px-1 text-label font-body text-text-muted">{t('settings.footnote')}</p>
    </section>
  )
}

/** A settings row whose control (the month choices) sits under its title, divided like a SettingRow. */
function WindowRow({ id, title, hint, choices, value, onChange }: { id: string; title: string; hint: string; choices: readonly number[]; value: number; onChange: (months: number) => void }) {
  const { t } = useTranslation('ship-equipment')
  return (
    <div className="flex flex-col gap-3 border-t border-divider px-4 py-4 medium:px-5" data-testid={id}>
      <div className="min-w-0">
        <p id={`${id}-title`} className="text-body-lg break-words text-text">
          {title}
        </p>
        <p className="mt-0.5 text-label font-body text-text-muted">{hint}</p>
      </div>
      <PillGroup<string>
        labelledBy={`${id}-title`}
        label={title}
        options={choices.map((n) => ({ value: String(n), label: t('settings.months', { count: n }) }))}
        value={String(value)}
        onChange={(next) => onChange(Number(next))}
        testId={`${id}-choices`}
      />
    </div>
  )
}
