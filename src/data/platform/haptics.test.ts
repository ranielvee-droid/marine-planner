import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@capacitor/haptics', () => ({
  Haptics: {
    impact: vi.fn(async () => {}),
    selectionChanged: vi.fn(async () => {}),
    notification: vi.fn(async () => {}),
  },
  ImpactStyle: { Heavy: 'HEAVY', Medium: 'MEDIUM', Light: 'LIGHT' },
  NotificationType: { Success: 'SUCCESS', Warning: 'WARNING', Error: 'ERROR' },
}))
vi.mock('./capacitor', () => ({ isNative: vi.fn(() => false) }))

import { Haptics } from '@capacitor/haptics'

import { isNative } from './capacitor'
import { error, haptics, isHapticsEnabled, selection, setHapticsEnabled, success, tap, warning } from './haptics'

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(Haptics.impact).mockResolvedValue(undefined)
  vi.mocked(Haptics.selectionChanged).mockResolvedValue(undefined)
  vi.mocked(Haptics.notification).mockResolvedValue(undefined)
  vi.mocked(isNative).mockReturnValue(false)
  setHapticsEnabled(true)
})

describe('haptics on web', () => {
  it('does nothing and resolves', async () => {
    await Promise.all([tap(), selection(), success(), warning(), error()])
    expect(Haptics.impact).not.toHaveBeenCalled()
    expect(Haptics.selectionChanged).not.toHaveBeenCalled()
    expect(Haptics.notification).not.toHaveBeenCalled()
  })
})

describe('haptics on native', () => {
  beforeEach(() => {
    vi.mocked(isNative).mockReturnValue(true)
  })

  it('maps each helper to the matching plugin effect', async () => {
    await tap()
    expect(Haptics.impact).toHaveBeenCalledWith({ style: 'LIGHT' })
    await selection()
    expect(Haptics.selectionChanged).toHaveBeenCalledTimes(1)
    await success()
    await warning()
    await error()
    expect(Haptics.notification).toHaveBeenNthCalledWith(1, { type: 'SUCCESS' })
    expect(Haptics.notification).toHaveBeenNthCalledWith(2, { type: 'WARNING' })
    expect(Haptics.notification).toHaveBeenNthCalledWith(3, { type: 'ERROR' })
  })

  it('is silent when the user disabled haptics', async () => {
    setHapticsEnabled(false)
    expect(isHapticsEnabled()).toBe(false)
    await tap()
    await success()
    expect(Haptics.impact).not.toHaveBeenCalled()
    expect(Haptics.notification).not.toHaveBeenCalled()
  })

  it('swallows plugin failures', async () => {
    vi.mocked(Haptics.impact).mockRejectedValue(new Error('no vibrator'))
    vi.mocked(Haptics.notification).mockRejectedValue(new Error('no vibrator'))
    await expect(tap()).resolves.toBeUndefined()
    await expect(error()).resolves.toBeUndefined()
  })

  it('exposes the same functions through the grouped object', async () => {
    haptics.setEnabled(true)
    expect(haptics.isEnabled()).toBe(true)
    await haptics.tap()
    expect(Haptics.impact).toHaveBeenCalledTimes(1)
  })
})

describe('haptics (adversarial)', () => {
  it('swallows a plugin that throws synchronously', async () => {
    vi.mocked(isNative).mockReturnValue(true)
    vi.mocked(Haptics.impact).mockImplementation(() => {
      throw new Error('no vibrator')
    })
    await expect(tap()).resolves.toBeUndefined()
  })

  it('re-enabling after disabling fires again', async () => {
    vi.mocked(isNative).mockReturnValue(true)
    setHapticsEnabled(false)
    await success()
    setHapticsEnabled(true)
    await success()
    expect(Haptics.notification).toHaveBeenCalledTimes(1)
  })
})
