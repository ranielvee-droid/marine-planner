import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { isAlertSettingKey, requestAlertsReschedule } from '@/data/platform/alertsRescheduler'
import { reportError } from '@/data/platform/errorReporting'
import { setHapticsEnabled } from '@/data/platform/haptics'
import { patchSetting, setSetting } from '@/data/repositories'
import type { ObjectSettingKey } from '@/data/repositories/settings'
import type { SettingKey, SettingValue, Settings } from '@/domain/settings'
import { toast } from '@/design/components/toastStore'
import { type Theme, useThemeStore } from '@/design/theme'
import { changeLanguage, i18n } from '@/i18n'

import { applySystemBars } from '../systemBars'
import { useDb } from './DbProvider'

export interface SettingsContextValue {
  settings: Settings
  /** Validates (zod) and writes one setting, then applies its side effects (theme, language, haptics). */
  setSetting: <K extends SettingKey>(key: K, value: SettingValue<K>) => Promise<SettingValue<K>>
  /** Shallow-merges into an object setting (units, time, backup, security, ...). */
  patchSetting: <K extends ObjectSettingKey>(key: K, patch: Partial<SettingValue<K>>) => Promise<SettingValue<K>>
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

/** localStorage flag: the one-time "Night theme on" hint was shown (DESIGN.md Night rule 10). */
export const NIGHT_HINT_KEY = 'sa.nightHintShown'

function nightHintShown(): boolean {
  try {
    return localStorage.getItem(NIGHT_HINT_KEY) === '1'
  } catch {
    return true
  }
}

function markNightHintShown(): void {
  try {
    localStorage.setItem(NIGHT_HINT_KEY, '1')
  } catch {
    // Storage unavailable: the hint may show again next time; harmless.
  }
}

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
 * Side effects live here so every writer gets them: theme -> theme store (+ Android bars),
 * language -> i18next. Theme changes made anywhere (the one-tap toggle in the app bar, the
 * ThemeSwitcher in Settings) are persisted to the `theme` setting from the theme store.
 */
export function SettingsProvider({ initial, children, onAlertSettingsChange }: SettingsProviderProps) {
  const db = useDb()
  const [settings, setSettings] = useState<Settings>(initial)
  const stored = useRef<Settings['theme']>(initial.theme)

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
      if (key === 'theme') {
        stored.current = saved as Settings['theme']
        useThemeStore.getState().setTheme(saved as Settings['theme'])
      }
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

  // Persist theme changes from the theme store; follow with the Android bars and the Night hint.
  useEffect(() => {
    const persist = (theme: Settings['theme']): void => {
      if (theme === stored.current) return
      stored.current = theme
      setSettings((prev) => ({ ...prev, theme }))
      setSetting(db, 'theme', theme).catch((err: unknown) => reportError(err, { source: 'settings.theme' }))
    }
    // Boot may have adopted the localStorage mirror over an `auto` setting: store it now.
    persist(useThemeStore.getState().theme)
    void applySystemBars(useThemeStore.getState().resolved)
    return useThemeStore.subscribe((state, prev) => {
      persist(state.theme)
      if (state.resolved !== prev.resolved) {
        void applySystemBars(state.resolved)
        if (isEnteringNight(prev.resolved, state.resolved) && !nightHintShown()) {
          markNightHintShown()
          toast({ message: i18n.t('shell:boot.nightOn'), kind: 'info' })
        }
      }
    })
  }, [db])

  const value = useMemo<SettingsContextValue>(() => ({ settings, setSetting: write, patchSetting: patch }), [settings, write, patch])
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

function isEnteringNight(prev: Theme, next: Theme): boolean {
  return prev !== 'night' && next === 'night'
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSettings(): SettingsContextValue {
  const value = useContext(SettingsContext)
  if (!value) throw new Error('useSettings must be used inside <SettingsProvider>')
  return value
}
