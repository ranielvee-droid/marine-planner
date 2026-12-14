import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createAttemptGuard, resetLockStore, useLockStore } from '@/data/security'
import { SETTINGS, type Settings } from '@/domain/settings'
import { refreshMotionTier } from '@/design/motionTier'
import { renderWithProviders } from '@/test/utils'

import { resetLockGuard } from '../guard'
import { LockScreen } from '../LockScreen'
import { biometricMock, pinMock, resetSecurityMocks } from './mocks'

vi.mock('@/data/security/pin', async (importOriginal) => {
  const { pinMock: mock } = await import('./mocks')
  return { ...(await importOriginal<object>()), ...mock }
})
vi.mock('@/data/security/biometric', async (importOriginal) => {
  const { biometricMock: mock } = await import('./mocks')
  return { ...(await importOriginal<object>()), ...mock }
})

function settingsWith(security: Partial<Settings['security']>): Settings {
  return { ...structuredClone(SETTINGS), security: { ...SETTINGS.security, appLock: true, ...security } }
}

function typePin(pin: string): void {
  for (const digit of pin) fireEvent.click(screen.getByRole('button', { name: digit }))
}

let closers: (() => Promise<void>)[] = []
async function show(scope: 'app' | 'me', security: Partial<Settings['security']> = {}, onUnlocked = vi.fn()) {
  const result = await renderWithProviders(<LockScreen scope={scope} onUnlocked={onUnlocked} />, { settings: settingsWith(security) })
  closers.push(() => result.db.close())
  return { ...result, onUnlocked }
}

beforeEach(() => {
  resetSecurityMocks()
  resetLockGuard()
  resetLockStore()
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  for (const close of closers) await close()
  closers = []
})

describe('LockScreen: PIN entry', () => {
  it('verifies the PIN, clears the scope in the lock store and calls onUnlocked', async () => {
    useLockStore.getState().lock('app')
    const { onUnlocked } = await show('app')
    typePin('2580')
    expect(screen.getByRole('img', { name: '4 digits entered' })).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('pin-submit'))
    await waitFor(() => expect(onUnlocked).toHaveBeenCalledTimes(1))
    expect(pinMock.verifyPin).toHaveBeenCalledWith('2580')
    expect(useLockStore.getState().locked.app).toBe(false)
  })

  it('starts with four empty dots and grows with the digits, never showing the PIN length ahead', async () => {
    await show('app')
    const dots = () => screen.getByTestId('lock-panel-app').querySelectorAll('[role="img"] > span')
    expect(dots()).toHaveLength(4)
    typePin('12')
    expect(dots()).toHaveLength(4)
    typePin('34567')
    expect(dots()).toHaveLength(7)
  })

  it('tells how many attempts are left after a wrong PIN and clears the dots', async () => {
    const { onUnlocked } = await show('app')
    typePin('1111')
    fireEvent.click(screen.getByTestId('pin-submit'))
    expect(await screen.findByTestId('pin-wrong')).toHaveTextContent('Wrong PIN. 4 attempts left')
    expect(screen.getByRole('img', { name: 'No digits entered' })).toBeInTheDocument()
    expect(onUnlocked).not.toHaveBeenCalled()
  })

  it('tablets: a wrong PIN plays the kit error shake on the dots (6 px at most); the keys never move', async () => {
    const tablet = { screen: { width: 1232, height: 1973 }, matchMedia: () => ({ matches: false }) }
    const phone = { screen: { width: 412, height: 915 }, matchMedia: () => ({ matches: false }) }
    refreshMotionTier(tablet as unknown as Window)
    const animate = vi.fn(() => ({ cancel: () => undefined }) as unknown as Animation)
    Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true, writable: true })
    try {
      await show('app')
      typePin('1111')
      fireEvent.click(screen.getByTestId('pin-submit'))
      await screen.findByTestId('pin-wrong')
      await waitFor(() => expect(animate).toHaveBeenCalledTimes(1))
      const calls = animate.mock.calls as unknown as [Keyframe[], KeyframeAnimationOptions][]
      const [frames, options] = calls[0]!
      expect(animate.mock.instances[0]).toBe(screen.getByTestId('pin-dots'))
      const offsets = frames.map((frame) => Math.abs(Number(String(frame.transform).match(/-?\d+/)?.[0] ?? 0)))
      expect(Math.max(...offsets)).toBeLessThanOrEqual(6)
      expect(options.duration).toBe(240)
      // A6: the PIN keys have no transition and no scale.
      const key = screen.getByRole('button', { name: '5' })
      expect(key.className).not.toMatch(/scale|transition/)
    } finally {
      delete (HTMLElement.prototype as { animate?: unknown }).animate
      refreshMotionTier(phone as unknown as Window)
    }
  })

  it('asks for the full PIN when fewer than 4 digits are entered, without spending an attempt', async () => {
    await show('app')
    typePin('12')
    fireEvent.click(screen.getByTestId('pin-submit'))
    expect(await screen.findByText('Enter your full PIN, then tap Unlock.')).toBeInTheDocument()
    expect(pinMock.verifyPin).not.toHaveBeenCalled()
  })

  it('accepts a hardware keyboard (digits, Backspace, Enter)', async () => {
    const { onUnlocked } = await show('app')
    for (const key of ['2', '5', '8', '9', 'Backspace', '0']) fireEvent.keyDown(window, { key })
    fireEvent.keyDown(window, { key: 'Enter' })
    await waitFor(() => expect(onUnlocked).toHaveBeenCalled())
    expect(pinMock.verifyPin).toHaveBeenCalledWith('2580')
  })

  it('shows a designed error when the PIN store fails', async () => {
    pinMock.verifyPin.mockRejectedValueOnce(new Error('storage'))
    await show('app')
    typePin('2580')
    fireEvent.click(screen.getByTestId('pin-submit'))
    expect(await screen.findByText('Something went wrong. Try again.')).toBeInTheDocument()
  })

  it('renders the Me variant inline with its own heading and keeps the theme control off it', async () => {
    useLockStore.getState().lock('me')
    const { onUnlocked } = await show('me')
    expect(screen.getByRole('heading', { level: 2, name: 'Me section is locked' })).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup')).toBeNull()
    typePin('2580')
    fireEvent.click(screen.getByTestId('pin-submit'))
    await waitFor(() => expect(onUnlocked).toHaveBeenCalled())
    expect(useLockStore.getState().locked.me).toBe(false)
  })

  it('keeps the theme control on the full-screen app lock', async () => {
    await show('app')
    // The one theme control (ThemeControl): icon-only segments on phones, named "Night red theme".
    expect(screen.getAllByRole('radio', { name: /^Night red/ }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('radiogroup', { name: 'Theme' }).length).toBeGreaterThan(0)
  })
})

describe('LockScreen: cool-down', () => {
  it('counts down live in the numeral face and opens the keypad again at zero', async () => {
    let clock = 1_000_000
    resetLockGuard(createAttemptGuard({ maxAttempts: 2, cooldownMs: 5_000, now: () => clock }))
    await show('app')
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })

    for (let i = 0; i < 2; i++) {
      typePin('1111')
      fireEvent.click(screen.getByTestId('pin-submit'))
      await waitFor(() => expect(pinMock.verifyPin).toHaveBeenCalledTimes(i + 1))
      await waitFor(() => expect(screen.getByTestId('pin-submit')).not.toHaveAttribute('aria-busy', 'true'))
    }
    const timer = await screen.findByRole('timer')
    expect(timer).toHaveTextContent('5s')
    expect(timer.querySelector('.numerals')).not.toBeNull()
    expect(screen.getByRole('button', { name: '1' })).toBeDisabled()

    clock += 2_100
    act(() => {
      vi.advanceTimersByTime(250)
    })
    expect(screen.getByRole('timer')).toHaveTextContent('3s')

    clock += 3_000
    act(() => {
      vi.advanceTimersByTime(250)
    })
    expect(screen.queryByRole('timer')).toBeNull()
    expect(screen.getByRole('button', { name: '1' })).toBeEnabled()
  })

  it('starts in the cool-down when the shared guard is still cooling (prompt reopened)', async () => {
    const guard = createAttemptGuard({ maxAttempts: 1, cooldownMs: 30_000 })
    guard.recordFailure()
    resetLockGuard(guard)
    await show('me')
    expect(screen.getByTestId('pin-cooldown')).toHaveTextContent('Too many wrong attempts')
  })
})

describe('LockScreen: fingerprint button', () => {
  it.each([
    { available: true, enabled: true, visible: true },
    { available: true, enabled: false, visible: false },
    { available: false, enabled: true, visible: false },
    { available: false, enabled: false, visible: false },
  ])('available=$available enabled=$enabled -> visible=$visible', async ({ available, enabled, visible }) => {
    biometricMock.getBiometricAvailability.mockResolvedValue(available ? { available: true, kind: 'fingerprint' } : { available: false, code: 'biometryNotEnrolled' })
    await show('me', { biometric: enabled })
    await waitFor(() => expect(biometricMock.getBiometricAvailability).toHaveBeenCalled())
    if (visible) expect(await screen.findByRole('button', { name: 'Use fingerprint' })).toBeInTheDocument()
    else {
      await act(async () => {
        await Promise.resolve()
      })
      expect(screen.queryByRole('button', { name: 'Use fingerprint' })).toBeNull()
    }
  })

  it('unlocks when the fingerprint is accepted', async () => {
    biometricMock.getBiometricAvailability.mockResolvedValue({ available: true, kind: 'fingerprint' })
    biometricMock.authenticateBiometric.mockResolvedValue({ ok: true })
    useLockStore.getState().lock('me')
    const { onUnlocked } = await show('me', { biometric: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Use fingerprint' }))
    await waitFor(() => expect(onUnlocked).toHaveBeenCalled())
    expect(useLockStore.getState().locked.me).toBe(false)
  })

  it('offers the prompt once on its own on the app lock and maps failures to words', async () => {
    biometricMock.getBiometricAvailability.mockResolvedValue({ available: true, kind: 'fingerprint' })
    biometricMock.authenticateBiometric.mockResolvedValue({ ok: false, code: 'biometryLockout', message: 'raw plugin text', cancelled: false })
    const { onUnlocked } = await show('app', { biometric: true })
    expect(await screen.findByText('Fingerprint is paused after too many tries. Use your PIN.')).toBeInTheDocument()
    expect(screen.queryByText('raw plugin text')).toBeNull()
    expect(biometricMock.authenticateBiometric).toHaveBeenCalledTimes(1)
    expect(onUnlocked).not.toHaveBeenCalled()
  })
})
