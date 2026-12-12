import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/data/platform/capacitor', () => ({ isNative: vi.fn(() => false) }))
vi.mock('@aparajita/capacitor-biometric-auth', async (importOriginal) => {
  const actual = await importOriginal<typeof BiometricAuthModule>()
  return { ...actual, BiometricAuth: { checkBiometry: vi.fn(), authenticate: vi.fn() } }
})

import type * as BiometricAuthModule from '@aparajita/capacitor-biometric-auth'
import { BiometricAuth, BiometryError, BiometryErrorType, BiometryType, type CheckBiometryResult } from '@aparajita/capacitor-biometric-auth'

import { isNative } from '@/data/platform/capacitor'

import { authenticateBiometric, getBiometricAvailability, kindFromBiometryTypes } from './biometric'

function checkResult(overrides: Partial<CheckBiometryResult> = {}): CheckBiometryResult {
  return {
    isAvailable: true,
    strongBiometryIsAvailable: true,
    biometryType: BiometryType.fingerprintAuthentication,
    biometryTypes: [BiometryType.fingerprintAuthentication],
    deviceIsSecure: true,
    reason: '',
    code: BiometryErrorType.none,
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(isNative).mockReturnValue(false)
})

describe('on web', () => {
  it('reports biometry as unavailable without calling the plugin', async () => {
    const availability = await getBiometricAvailability()
    expect(availability.available).toBe(false)
    expect(availability.code).toBe('unsupported-platform')
    expect(BiometricAuth.checkBiometry).not.toHaveBeenCalled()
  })

  it('fails authentication cleanly', async () => {
    const result = await authenticateBiometric({ reason: 'Unlock' })
    expect(result).toEqual({ ok: false, code: 'unsupported-platform', message: expect.any(String), cancelled: false })
    expect(BiometricAuth.authenticate).not.toHaveBeenCalled()
  })
})

describe('getBiometricAvailability on native', () => {
  beforeEach(() => {
    vi.mocked(isNative).mockReturnValue(true)
  })

  it('maps an enrolled fingerprint', async () => {
    vi.mocked(BiometricAuth.checkBiometry).mockResolvedValue(checkResult())
    expect(await getBiometricAvailability()).toEqual({ available: true, kind: 'fingerprint', strong: true })
  })

  it('reports multiple when several kinds are supported', async () => {
    vi.mocked(BiometricAuth.checkBiometry).mockResolvedValue(
      checkResult({
        biometryType: BiometryType.faceAuthentication,
        biometryTypes: [BiometryType.faceAuthentication, BiometryType.fingerprintAuthentication],
        strongBiometryIsAvailable: false,
      }),
    )
    expect(await getBiometricAvailability()).toEqual({ available: true, kind: 'multiple', strong: false })
  })

  it('passes through the reason and code when nothing is enrolled', async () => {
    vi.mocked(BiometricAuth.checkBiometry).mockResolvedValue(
      checkResult({ isAvailable: false, biometryType: BiometryType.none, biometryTypes: [], reason: 'No biometry enrolled', code: BiometryErrorType.biometryNotEnrolled }),
    )
    expect(await getBiometricAvailability()).toEqual({ available: false, code: 'biometryNotEnrolled', reason: 'No biometry enrolled' })
  })

  it('never throws when the plugin fails', async () => {
    vi.mocked(BiometricAuth.checkBiometry).mockRejectedValue(new Error('bridge down'))
    expect(await getBiometricAvailability()).toEqual({ available: false, code: 'error', reason: 'bridge down' })
  })
})

describe('authenticateBiometric on native', () => {
  beforeEach(() => {
    vi.mocked(isNative).mockReturnValue(true)
  })

  it('resolves ok and forwards the prompt texts without device-credential fallback', async () => {
    vi.mocked(BiometricAuth.authenticate).mockResolvedValue(undefined)
    const result = await authenticateBiometric({ reason: 'Unlock the app', title: 'Seafarer Assistant', subtitle: 'Use your fingerprint', cancelTitle: 'Use PIN' })
    expect(result).toEqual({ ok: true })
    expect(BiometricAuth.authenticate).toHaveBeenCalledWith(
      expect.objectContaining({
        reason: 'Unlock the app',
        androidTitle: 'Seafarer Assistant',
        androidSubtitle: 'Use your fingerprint',
        cancelTitle: 'Use PIN',
        allowDeviceCredential: false,
      }),
    )
  })

  it('reports a user cancel as cancelled with the plugin code', async () => {
    vi.mocked(BiometricAuth.authenticate).mockRejectedValue(new BiometryError('Cancelled by user', BiometryErrorType.userCancel))
    expect(await authenticateBiometric({ reason: 'Unlock' })).toEqual({ ok: false, code: 'userCancel', message: 'Cancelled by user', cancelled: true })
  })

  it('reports a lockout as a failure, not a cancel', async () => {
    vi.mocked(BiometricAuth.authenticate).mockRejectedValue(new BiometryError('Too many attempts', BiometryErrorType.biometryLockout))
    expect(await authenticateBiometric({ reason: 'Unlock' })).toEqual({ ok: false, code: 'biometryLockout', message: 'Too many attempts', cancelled: false })
  })

  it('wraps unknown errors', async () => {
    vi.mocked(BiometricAuth.authenticate).mockRejectedValue(new TypeError('weird'))
    expect(await authenticateBiometric({ reason: 'Unlock' })).toEqual({ ok: false, code: 'unknown', message: 'weird', cancelled: false })
    vi.mocked(BiometricAuth.authenticate).mockRejectedValue('string failure')
    expect(await authenticateBiometric({ reason: 'Unlock' })).toMatchObject({ ok: false, code: 'unknown', message: 'string failure' })
  })
})

describe('kindFromBiometryTypes', () => {
  it('maps plugin enums to UI kinds', () => {
    expect(kindFromBiometryTypes(BiometryType.fingerprintAuthentication, [BiometryType.fingerprintAuthentication])).toBe('fingerprint')
    expect(kindFromBiometryTypes(BiometryType.touchId, [BiometryType.touchId])).toBe('fingerprint')
    expect(kindFromBiometryTypes(BiometryType.faceId, [BiometryType.faceId])).toBe('face')
    expect(kindFromBiometryTypes(BiometryType.irisAuthentication, [BiometryType.irisAuthentication])).toBe('iris')
    expect(kindFromBiometryTypes(BiometryType.none, [])).toBe('unknown')
    expect(kindFromBiometryTypes(BiometryType.none, [BiometryType.faceAuthentication])).toBe('face')
    expect(kindFromBiometryTypes(BiometryType.fingerprintAuthentication, [BiometryType.fingerprintAuthentication, BiometryType.irisAuthentication])).toBe('multiple')
    expect(kindFromBiometryTypes(BiometryType.fingerprintAuthentication, [BiometryType.fingerprintAuthentication, BiometryType.touchId])).toBe('fingerprint')
  })
})

describe('adversarial', () => {
  beforeEach(() => vi.mocked(isNative).mockReturnValue(true))

  it('keeps the code of a bridge error that is not a BiometryError', async () => {
    vi.mocked(BiometricAuth.authenticate).mockRejectedValue(Object.assign(new Error('plugin gone'), { code: 'UNAVAILABLE' }))
    expect(await authenticateBiometric({ reason: 'Unlock' })).toEqual({
      ok: false,
      code: 'UNAVAILABLE',
      message: 'plugin gone',
      cancelled: false,
    })
  })

  it('treats a raw userCancel code from the bridge as a cancel', async () => {
    vi.mocked(BiometricAuth.authenticate).mockRejectedValue({ code: 'userCancel', message: 'x' })
    expect(await authenticateBiometric({ reason: 'Unlock' })).toMatchObject({ ok: false, code: 'userCancel', cancelled: true })
  })

  it('never throws when checkBiometry rejects with a non-Error value', async () => {
    vi.mocked(BiometricAuth.checkBiometry).mockRejectedValue(undefined)
    expect(await getBiometricAvailability()).toMatchObject({ available: false, code: 'error' })
  })

  it('reports multiple kinds when fingerprint and face are both enrolled', () => {
    expect(
      kindFromBiometryTypes(BiometryType.fingerprintAuthentication, [
        BiometryType.fingerprintAuthentication,
        BiometryType.faceAuthentication,
      ]),
    ).toBe('multiple')
  })

  it('never offers the device credential (the app PIN is the fallback)', async () => {
    vi.mocked(BiometricAuth.authenticate).mockResolvedValue(undefined)
    await authenticateBiometric({ reason: 'Unlock', title: 'T' })
    expect(BiometricAuth.authenticate).toHaveBeenCalledWith(expect.objectContaining({ allowDeviceCredential: false, androidTitle: 'T' }))
  })
})
