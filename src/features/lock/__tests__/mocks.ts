import { vi } from 'vitest'

import type { BiometricAuthResult, BiometricAvailability } from '@/data/security'

/** Shared mock state for pin.ts and biometric.ts (see vi.mock calls in each test file). */
export const pinMock = {
  hasPin: vi.fn<() => Promise<boolean>>(),
  setPin: vi.fn<(pin: string) => Promise<void>>(),
  verifyPin: vi.fn<(pin: string) => Promise<boolean>>(),
  clearPin: vi.fn<() => Promise<void>>(),
}

export const biometricMock = {
  getBiometricAvailability: vi.fn<() => Promise<BiometricAvailability>>(),
  authenticateBiometric: vi.fn<() => Promise<BiometricAuthResult>>(),
}

export function resetSecurityMocks(): void {
  pinMock.hasPin.mockReset().mockResolvedValue(true)
  pinMock.setPin.mockReset().mockResolvedValue(undefined)
  pinMock.verifyPin.mockReset().mockImplementation(async (pin) => pin === '2580')
  pinMock.clearPin.mockReset().mockResolvedValue(undefined)
  biometricMock.getBiometricAvailability.mockReset().mockResolvedValue({ available: false, code: 'unsupported-platform' })
  biometricMock.authenticateBiometric.mockReset().mockResolvedValue({ ok: false, code: 'userCancel', message: 'cancel', cancelled: true })
}
