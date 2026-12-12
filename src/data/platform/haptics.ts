import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'

import { isNative } from './capacitor'

let hapticsEnabled = true

/** Mirrors the user's haptics preference; the settings module calls this on boot and on change. */
export function setHapticsEnabled(flag: boolean): void {
  hapticsEnabled = flag
}

export function isHapticsEnabled(): boolean {
  return hapticsEnabled
}

async function fire(effect: () => Promise<void>): Promise<void> {
  if (!hapticsEnabled || !isNative()) return
  try {
    await effect()
  } catch {
    // Haptics are a courtesy. A missing vibrator must never surface as an error.
  }
}

/** Light tick for taps on buttons and toggles. */
export function tap(): Promise<void> {
  return fire(() => Haptics.impact({ style: ImpactStyle.Light }))
}

/** Subtle hint when a selection changes (segmented controls, pickers). */
export function selection(): Promise<void> {
  return fire(() => Haptics.selectionChanged())
}

export function success(): Promise<void> {
  return fire(() => Haptics.notification({ type: NotificationType.Success }))
}

export function warning(): Promise<void> {
  return fire(() => Haptics.notification({ type: NotificationType.Warning }))
}

export function error(): Promise<void> {
  return fire(() => Haptics.notification({ type: NotificationType.Error }))
}

/** Grouped export for callers that prefer `haptics.tap()` over named imports. */
export const haptics = {
  tap,
  selection,
  success,
  warning,
  error,
  setEnabled: setHapticsEnabled,
  isEnabled: isHapticsEnabled,
} as const
