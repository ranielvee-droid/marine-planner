import { useCallback, useState } from 'react'

import { useSettings } from '@/app/providers'
import { useAutosave, type AutosaveState } from '@/data/autosave'
import type { SettingKey, SettingValue } from '@/domain/settings'

/** Keys whose whole value the Settings screens own (nothing else writes them while open). */
export type OwnedSettingKey = Extract<SettingKey, 'language' | 'units' | 'time' | 'alerts'>

export interface SettingAutosave<K extends OwnedSettingKey> {
  value: SettingValue<K>
  setValue: (next: SettingValue<K> | ((prev: SettingValue<K>) => SettingValue<K>)) => void
  autosave: AutosaveState
}

/**
 * Local value + autosave through `useSettings().setSetting` (zod-validated, applies side effects
 * such as the language). Delay 0 by default: a setting takes effect the moment it is chosen.
 */
export function useSettingAutosave<K extends OwnedSettingKey>(key: K, delay = 0): SettingAutosave<K> {
  const { settings, setSetting } = useSettings()
  const [value, setValue] = useState<SettingValue<K>>(settings[key])
  const save = useCallback(
    async (next: SettingValue<K>) => {
      await setSetting(key, next)
    },
    [key, setSetting],
  )
  const autosave = useAutosave({ value, save, delay })
  return { value, setValue, autosave }
}
