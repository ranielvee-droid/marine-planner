import { describe, expect, it } from 'vitest'

import { computeScopesToLock, shouldLockAfterBackground } from './autoLock'

const hiddenAt = '2026-12-12T10:00:00.000Z'

describe('shouldLockAfterBackground', () => {
  it('locks only once the configured minutes have passed', () => {
    expect(shouldLockAfterBackground(hiddenAt, '2026-12-12T10:04:59.999Z', 5)).toBe(false)
    expect(shouldLockAfterBackground(hiddenAt, '2026-12-12T10:05:00.000Z', 5)).toBe(true)
    expect(shouldLockAfterBackground(hiddenAt, '2026-12-12T11:00:00.000Z', 5)).toBe(true)
    expect(shouldLockAfterBackground(hiddenAt, '2026-12-12T10:00:30.000Z', 0.5)).toBe(true)
  })

  it('locks immediately when the delay is zero or nonsense', () => {
    expect(shouldLockAfterBackground(hiddenAt, '2026-12-12T10:00:00.001Z', 0)).toBe(true)
    expect(shouldLockAfterBackground(hiddenAt, '2026-12-12T10:00:00.000Z', -3)).toBe(true)
    expect(shouldLockAfterBackground(hiddenAt, '2026-12-12T10:00:00.000Z', Number.NaN)).toBe(true)
  })

  it('does not lock when the app was never hidden', () => {
    expect(shouldLockAfterBackground(null, '2026-12-12T10:05:00.000Z', 5)).toBe(false)
    expect(shouldLockAfterBackground(undefined, '2026-12-12T10:05:00.000Z', 5)).toBe(false)
    expect(shouldLockAfterBackground('', '2026-12-12T10:05:00.000Z', 5)).toBe(false)
  })

  it('fails safe on unparseable timestamps or a clock that went backwards', () => {
    expect(shouldLockAfterBackground('yesterday', '2026-12-12T10:00:01.000Z', 5)).toBe(true)
    expect(shouldLockAfterBackground(hiddenAt, 'now', 5)).toBe(true)
    expect(shouldLockAfterBackground(hiddenAt, '2026-12-12T09:59:00.000Z', 5)).toBe(true)
  })
})

describe('computeScopesToLock', () => {
  it('maps settings flags to scopes in a stable order', () => {
    expect(computeScopesToLock({ appLock: false, meLock: false })).toEqual([])
    expect(computeScopesToLock({ appLock: true, meLock: false })).toEqual(['app'])
    expect(computeScopesToLock({ appLock: false, meLock: true })).toEqual(['me'])
    expect(computeScopesToLock({ appLock: true, meLock: true })).toEqual(['app', 'me'])
  })

  it('ignores unrelated settings fields', () => {
    const settings = { appLock: true, meLock: false, biometric: true, autoLockMinutes: 5, dbEncrypted: false }
    expect(computeScopesToLock(settings)).toEqual(['app'])
  })
})
