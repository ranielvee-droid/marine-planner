import {
  AndroidBiometryStrength,
  BiometricAuth,
  BiometryError,
  BiometryErrorType,
  BiometryType,
} from '@aparajita/capacitor-biometric-auth'

import { isNative } from '@/data/platform/capacitor'

export type BiometricKind = 'fingerprint' | 'face' | 'iris' | 'multiple' | 'unknown'

export interface BiometricAvailability {
  available: boolean
  /** Present when available. */
  kind?: BiometricKind
  /** True when Android class-3 (strong) biometry is enrolled. */
  strong?: boolean
  /** Why biometry is unavailable, when the system says. Plugin/system wording, not for direct display. */
  reason?: string
  /** BiometryErrorType value, `unsupported-platform` on web, or `error` when the plugin itself failed. */
  code?: string
}

export interface AuthenticateBiometricOptions {
  /** Shown in the system prompt (Android: description). */
  reason: string
  /** Android dialog title. */
  title?: string
  /** Android dialog subtitle. */
  subtitle?: string
  /** Text of the negative button. */
  cancelTitle?: string
}

export type BiometricAuthResult =
  | { ok: true }
  | {
      ok: false
      /** BiometryErrorType value, `unsupported-platform`, or `unknown`. UI maps codes to i18n strings. */
      code: string
      message: string
      /** True when the user or the system dismissed the prompt rather than failing it. */
      cancelled: boolean
    }

const CANCEL_CODES: ReadonlySet<string> = new Set<string>([
  BiometryErrorType.userCancel,
  BiometryErrorType.appCancel,
  BiometryErrorType.systemCancel,
])

function kindOf(type: BiometryType): BiometricKind {
  switch (type) {
    case BiometryType.fingerprintAuthentication:
    case BiometryType.touchId:
      return 'fingerprint'
    case BiometryType.faceAuthentication:
    case BiometryType.faceId:
      return 'face'
    case BiometryType.irisAuthentication:
      return 'iris'
    default:
      return 'unknown'
  }
}

/** Maps the plugin's primary type and supported list to a UI kind. Exported for tests. */
export function kindFromBiometryTypes(primary: BiometryType, all: readonly BiometryType[]): BiometricKind {
  const kinds = new Set(all.filter((t) => t !== BiometryType.none).map(kindOf))
  kinds.delete('unknown')
  if (kinds.size > 1) return 'multiple'
  const primaryKind = kindOf(primary)
  if (primaryKind !== 'unknown') return primaryKind
  const [only] = kinds
  return only ?? 'unknown'
}

function codeOf(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('code' in error)) return null
  const { code } = error as { code: unknown }
  return typeof code === 'string' && code.length > 0 ? code : null
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  return typeof error === 'string' ? error : 'Unknown error'
}

/** Checks enrolment. Call on mount and on resume (enrolment can change in the background). Never throws. */
export async function getBiometricAvailability(): Promise<BiometricAvailability> {
  if (!isNative()) return { available: false, code: 'unsupported-platform', reason: 'Biometry is only available in the Android app' }
  try {
    const result = await BiometricAuth.checkBiometry()
    if (!result.isAvailable) {
      return {
        available: false,
        code: result.code || BiometryErrorType.biometryNotAvailable,
        reason: result.reason || undefined,
      }
    }
    return {
      available: true,
      kind: kindFromBiometryTypes(result.biometryType, result.biometryTypes),
      strong: result.strongBiometryIsAvailable,
    }
  } catch (error) {
    return { available: false, code: 'error', reason: messageOf(error) }
  }
}

/**
 * Prompts for biometry. Device credentials are not offered: the app PIN is the fallback,
 * so the lock screen keeps one consistent fallback path. Never throws.
 */
export async function authenticateBiometric(options: AuthenticateBiometricOptions): Promise<BiometricAuthResult> {
  if (!isNative()) {
    return { ok: false, code: 'unsupported-platform', message: 'Biometry is only available in the Android app', cancelled: false }
  }
  try {
    await BiometricAuth.authenticate({
      reason: options.reason,
      androidTitle: options.title,
      androidSubtitle: options.subtitle,
      cancelTitle: options.cancelTitle,
      allowDeviceCredential: false,
      androidBiometryStrength: AndroidBiometryStrength.weak,
      androidConfirmationRequired: false,
    })
    return { ok: true }
  } catch (error) {
    if (error instanceof BiometryError) {
      const code = error.code || 'unknown'
      return { ok: false, code, message: error.message, cancelled: CANCEL_CODES.has(code) }
    }
    // A bridge error whose code is not a BiometryErrorType still carries a useful code.
    const code = codeOf(error) ?? 'unknown'
    return { ok: false, code, message: messageOf(error), cancelled: CANCEL_CODES.has(code) }
  }
}
