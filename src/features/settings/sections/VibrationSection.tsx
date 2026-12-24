import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSettings } from '@/app/providers'
import { useAutosave } from '@/data/autosave'
import { SettingRow } from '@/design/components'

import { SectionFrame, SettingsGroup } from '../SectionFrame'

/** Vibration on key presses and saves: one switch, autosaved. */
export function VibrationSection({ delay = 0 }: { delay?: number }) {
  const { t } = useTranslation('settings')
  const { settings, setSetting } = useSettings()
  const [on, setOn] = useState(settings.haptics)
  const save = useCallback(
    async (value: boolean) => {
      await setSetting('haptics', value)
    },
    [setSetting],
  )
  const autosave = useAutosave({ value: on, save, delay })
  return (
    <SectionFrame id="vibration" title={t('sections.vibration.title')} status={autosave.status} onRetry={() => void autosave.retry()}>
      <SettingsGroup label={t('sections.vibration.title')} testId="vibration-group">
        <SettingRow title={t('vibration.title')} description={t('vibration.description')} toggle={{ checked: on, onChange: setOn }} data-testid="vibration-toggle" />
      </SettingsGroup>
    </SectionFrame>
  )
}
