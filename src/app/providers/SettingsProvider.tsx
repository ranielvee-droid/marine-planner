import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

import { isAlertSettingKey, requestAlertsReschedule } from '@/data/platform/alertsRescheduler'
import { setHapticsEnabled } from '@/data/platform/haptics'
import { patchSetting, setSetting } from '@/data/repositories'
import type { ObjectSettingKey } from '@/data/repositories/settings'
import type { SettingKey, SettingValue, Settings } from '@/domain/settings'
import { changeLanguage } from '@/i18n'

import { applySystemBars } from '../systemBars'
import { useDb } from './DbProvider'

export interface SettingsContextValue {
  settings: Settings
  /** Validates (zod) and writes one setting, then applies its side effects (language, haptics). */
  setSetting: <K extends SettingKey>(key: K, value: SettingValue<K>) => Promise<SettingValue<K>>
  /** Shallow-merges into an object setting (units, time, backup, security, ...). */
  patchSetting: <K extends ObjectSettingKey>(key: K, patch: Partial<SettingValue<K>>) => Promise<SettingValue<K>>
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

export interface SettingsProviderProps {
  initial: Settings
  children: ReactNode
  /**
   * Called after the `alerts`, `time` or `certificates` setting is saved, to re-plan the expiry
   * notifications. Default: the debounced `requestAlertsReschedule(db)`. Tests inject a spy.
   */
  onAlertSettingsChange?: (key: SettingKey) => void
}

/**
 * Settings state for the UI, read once at boot and written through the settings repository.
 * Side effects live here so every writer gets them: language -> i18next, haptics -> the vibration switch.
 * The app has one look (light, blue), so there is no theme to follow; the Android bars are set once.
 */
export function SettingsProvider({ initial, children, onAlertSettingsChange }: SettingsProviderProps) {
  const db = useDb()
  const [settings, setSettings] = useState<Settings>(initial)

  // Expiry notifications depend on these settings (data contract §8): re-plan after each change.
  const afterSave = useCallback(
    (key: SettingKey): void => {
      if (!isAlertSettingKey(key)) return
      if (onAlertSettingsChange) onAlertSettingsChange(key)
      else requestAlertsReschedule(db)
    },
    [db, onAlertSettingsChange],
  )

  const write = useCallback(
    async <K extends SettingKey>(key: K, value: SettingValue<K>): Promise<SettingValue<K>> => {
      const saved = await setSetting(db, key, value)
      setSettings((prev) => ({ ...prev, [key]: saved }))
      if (key === 'language') await changeLanguage(saved as string)
      if (key === 'haptics') setHapticsEnabled(saved as boolean)
      afterSave(key)
      return saved
    },
    [db, afterSave],
  )

  const patch = useCallback(
    async <K extends ObjectSettingKey>(key: K, value: Partial<SettingValue<K>>): Promise<SettingValue<K>> => {
      const saved = await patchSetting(db, key, value)
      setSettings((prev) => ({ ...prev, [key]: saved }))
      afterSave(key)
      return saved
    },
    [db, afterSave],
  )

  // Vibration preference follows the stored setting (also after a restore + reload).
  useEffect(() => {
    setHapticsEnabled(settings.haptics)
  }, [settings.haptics])

  // Android status and navigation bars: dark icons on the light ground.
  useEffect(() => {
    void applySystemBars()
  }, [])

  const value = useMemo<SettingsContextValue>(() => ({ settings, setSetting: write, patchSetting: patch }), [settings, write, patch])
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSettings(): SettingsContextValue {
  const value = useContext(SettingsContext)
  if (!value) throw new Error('useSettings must be used inside <SettingsProvider>')
  return value
}
