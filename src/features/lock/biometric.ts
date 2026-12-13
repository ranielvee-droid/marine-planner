import { useEffect, useState } from 'react'

import { type BiometricAvailability, getBiometricAvailability } from '@/data/security'

const KNOWN_ERRORS = new Set(['biometryLockout', 'biometryNotEnrolled', 'biometryNotAvailable', 'unsupported-platform', 'authenticationFailed'])

/** i18n key (namespace `lock`) for a failed biometric prompt; null when the user just cancelled. */
export function biometricErrorKey(result: { code: string; cancelled: boolean }): string | null {
  if (result.cancelled) return null
  return KNOWN_ERRORS.has(result.code) ? `biometric.errors.${result.code}` : 'biometric.errors.generic'
}

/** i18n key (namespace `lock`) explaining why the fingerprint toggle is off limits. */
export function biometricUnavailableKey(availability: BiometricAvailability): string {
  if (availability.code === 'unsupported-platform') return 'settings.fingerprintWeb'
  if (availability.code === 'biometryNotEnrolled') return 'settings.fingerprintNotEnrolled'
  return 'settings.fingerprintUnavailable'
}

/** Whether the lock screen shows "Use fingerprint": the sensor is usable AND the user turned it on. */
export function showBiometricButton(availability: BiometricAvailability | null, enabled: boolean): boolean {
  return enabled && availability?.available === true
}

/**
 * Biometric availability, read on mount and again whenever the app comes back to the
 * foreground (enrolment can change in Android settings meanwhile). `null` while unknown.
 */
export function useBiometricAvailability(check: () => Promise<BiometricAvailability> = getBiometricAvailability): BiometricAvailability | null {
  const [availability, setAvailability] = useState<BiometricAvailability | null>(null)
  useEffect(() => {
    let alive = true
    const read = (): void => {
      check().then(
        (result) => {
          if (alive) setAvailability(result)
        },
        () => {
          if (alive) setAvailability({ available: false, code: 'error' })
        },
      )
    }
    read()
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') read()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [check])
  return availability
}
