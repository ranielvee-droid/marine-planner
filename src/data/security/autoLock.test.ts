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

describe('autoLock (adversarial)', () => {
  const hidden = '2026-12-12T10:00:00.000Z'

  it('locks exactly at the boundary, not one millisecond before', () => {
    expect(shouldLockAfterBackground(hidden, '2026-12-12T10:04:59.999Z', 5)).toBe(false)
    expect(shouldLockAfterBackground(hidden, '2026-12-12T10:05:00.000Z', 5)).toBe(true)
  })

  it('fails safe on garbage, NaN and Infinity', () => {
    expect(shouldLockAfterBackground('not a date', '2026-12-12T10:00:00.000Z', 5)).toBe(true)
    expect(shouldLockAfterBackground(hidden, 'garbage', 5)).toBe(true)
    expect(shouldLockAfterBackground(hidden, hidden, Number.NaN)).toBe(true)
    expect(shouldLockAfterBackground(hidden, hidden, Number.POSITIVE_INFINITY)).toBe(true)
  })

  it('locks when the clock went backwards while hidden', () => {
    expect(shouldLockAfterBackground(hidden, '2026-12-12T09:00:00.000Z', 60)).toBe(true)
  })

  it('works across zone-offset ISO strings (same instant)', () => {
    expect(shouldLockAfterBackground('2026-12-12T18:00:00+08:00', '2026-12-12T10:04:00Z', 5)).toBe(false)
  })

  it('maps no scopes when neither lock is on', () => {
    expect(computeScopesToLock({ appLock: false, meLock: false })).toEqual([])
    expect(computeScopesToLock({ appLock: true, meLock: true })).toEqual(['app', 'me'])
  })
})
