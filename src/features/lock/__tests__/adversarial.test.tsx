import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getSetting } from '@/data/repositories'
import { createAttemptGuard, resetLockStore, useLockStore } from '@/data/security'
import { SETTINGS, type Settings } from '@/domain/settings'
import { useToastStore } from '@/design/components'
import SecuritySettingsSection from '@/features/settings/security/SecuritySettingsSection'
import { renderWithProviders } from '@/test/utils'

import { lockGuard, resetLockGuard } from '../guard'
import { LockScreen } from '../LockScreen'
import { PinPanel } from '../PinPanel'
import { SetPinFlow } from '../SetPinFlow'
import { biometricMock, pinMock, resetSecurityMocks } from './mocks'

vi.mock('@/data/security/pin', async (importOriginal) => {
  const { pinMock: mock } = await import('./mocks')
  return { ...(await importOriginal<object>()), ...mock }
})
vi.mock('@/data/security/biometric', async (importOriginal) => {
  const { biometricMock: mock } = await import('./mocks')
  return { ...(await importOriginal<object>()), ...mock }
})

let closers: (() => Promise<void>)[] = []

beforeEach(() => {
  resetSecurityMocks()
  resetLockGuard()
  resetLockStore()
  useToastStore.setState({ toasts: [] })
})

afterEach(async () => {
  cleanup()
  for (const close of closers) await close()
  closers = []
})

function typeIn(root: HTMLElement, pin: string): void {
  for (const digit of pin) fireEvent.click(within(root).getByRole('button', { name: digit }))
}

function key(k: string): void {
  fireEvent.keyDown(window, { key: k })
}

describe('hardware keyboard with stacked PIN prompts', () => {
  function panel(name: string, handlers: { onDigit: (d: string) => void; onSubmit: () => void }) {
    return <PinPanel data-testid={name} pin="" onDigit={handlers.onDigit} onBackspace={() => undefined} onSubmit={handlers.onSubmit} submitLabel="Go" />
  }

  it('sends keys only to the newest prompt, and back to the older one once the newer closes', () => {
    const lower = { onDigit: vi.fn(), onSubmit: vi.fn() }
    const upper = { onDigit: vi.fn(), onSubmit: vi.fn() }
    const { rerender } = render(
      <>
        {panel('lower', lower)}
        {panel('upper', upper)}
      </>,
    )
    key('7')
    key('Enter')
    expect(upper.onDigit).toHaveBeenCalledWith('7')
    expect(upper.onSubmit).toHaveBeenCalledTimes(1)
    expect(lower.onDigit).not.toHaveBeenCalled()
    expect(lower.onSubmit).not.toHaveBeenCalled()

    rerender(<>{panel('lower', lower)}</>)
    key('3')
    expect(lower.onDigit).toHaveBeenCalledWith('3')
  })

  it('typing the PIN into the app lock does not also confirm a "turn off app lock" sheet left open underneath', async () => {
    const onUnlocked = vi.fn()
    function Gate() {
      const locked = useLockStore((s) => s.locked.app)
      return locked ? <LockScreen scope="app" onUnlocked={onUnlocked} /> : null
    }
    const result = await renderWithProviders(
      <>
        <SecuritySettingsSection />
        <Gate />
      </>,
    )
    closers.push(() => result.db.close())
    await waitFor(() => expect(screen.queryByTestId('security-loading')).toBeNull())
    fireEvent.click(screen.getByRole('switch', { name: 'App lock' }))
    await waitFor(async () => expect((await getSetting(result.db, 'security')).appLock).toBe(true))
    fireEvent.click(screen.getByRole('switch', { name: 'App lock' }))
    await screen.findByRole('dialog', { name: 'Enter your PIN to turn off app lock' })

    // Auto-lock fires while the sheet is open: the lock screen mounts on top of it.
    act(() => useLockStore.getState().lock('app'))
    await screen.findByTestId('lock-screen')
    for (const digit of '2580') key(digit)
    key('Enter')
    await waitFor(() => expect(onUnlocked).toHaveBeenCalledTimes(1))
    // Only the lock screen checked the PIN; app lock is still on and the sheet still asks.
    expect(pinMock.verifyPin).toHaveBeenCalledTimes(1)
    expect((await getSetting(result.db, 'security')).appLock).toBe(true)
    expect(screen.getByRole('dialog', { name: 'Enter your PIN to turn off app lock' })).toBeInTheDocument()
  })
})

describe('SetPinFlow robustness', () => {
  it('keeps every digit of two key presses handled before a re-render', async () => {
    const onDone = vi.fn()
    const result = await renderWithProviders(<SetPinFlow onDone={onDone} onCancel={vi.fn()} />)
    closers.push(() => result.db.close())
    act(() => {
      for (const digit of '3947') window.dispatchEvent(new KeyboardEvent('keydown', { key: digit, cancelable: true }))
    })
    expect(screen.getByRole('img', { name: '4 digits entered' })).toBeInTheDocument()
  })

  it('saves only once when Save is pressed twice quickly', async () => {
    let release: () => void = () => undefined
    pinMock.setPin.mockImplementation(() => new Promise<void>((resolve) => (release = resolve)))
    const result = await renderWithProviders(<SetPinFlow onDone={vi.fn()} onCancel={vi.fn()} />)
    closers.push(() => result.db.close())
    const root = screen.getByTestId('set-pin-flow')
    typeIn(root, '3947')
    fireEvent.click(screen.getByTestId('pin-submit'))
    typeIn(root, '3947')
    act(() => {
      key('Enter')
      key('Enter')
    })
    expect(pinMock.setPin).toHaveBeenCalledTimes(1)
    await act(async () => release())
  })

  it('reports the saved PIN before the fingerprint step', async () => {
    biometricMock.getBiometricAvailability.mockResolvedValue({ available: true, kind: 'fingerprint' })
    const onSaved = vi.fn()
    const onDone = vi.fn()
    const result = await renderWithProviders(<SetPinFlow onSaved={onSaved} onDone={onDone} onCancel={vi.fn()} />)
    closers.push(() => result.db.close())
    await waitFor(() => expect(biometricMock.getBiometricAvailability).toHaveBeenCalled())
    const root = screen.getByTestId('set-pin-flow')
    typeIn(root, '3947')
    fireEvent.click(screen.getByTestId('pin-submit'))
    typeIn(root, '3947')
    fireEvent.click(screen.getByTestId('pin-submit'))
    await screen.findByTestId('setpin-biometric')
    expect(onSaved).toHaveBeenCalledTimes(1)
    expect(onDone).not.toHaveBeenCalled()
  })
})

describe('Security settings: dismissing the set-PIN sheet after the PIN was saved', () => {
  it('still shows the PIN as set and the lock switches become available', async () => {
    pinMock.hasPin.mockResolvedValue(false)
    biometricMock.getBiometricAvailability.mockResolvedValue({ available: true, kind: 'fingerprint' })
    const result = await renderWithProviders(<SecuritySettingsSection />)
    closers.push(() => result.db.close())
    await waitFor(() => expect(screen.queryByTestId('security-loading')).toBeNull())
    expect(screen.getByRole('switch', { name: 'App lock' })).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(screen.getByTestId('security-set-pin'))
    const sheet = await screen.findByRole('dialog', { name: 'Set a PIN' })
    typeIn(sheet, '3947')
    fireEvent.click(within(sheet).getByTestId('pin-submit'))
    typeIn(sheet, '3947')
    fireEvent.click(within(sheet).getByTestId('pin-submit'))
    await within(sheet).findByTestId('setpin-biometric')
    // Dismiss the sheet (Escape / Back) at the fingerprint step.
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('switch', { name: 'App lock' })).not.toHaveAttribute('aria-disabled')
    expect((await getSetting(result.db, 'security')).appLock).toBe(false)
    expect(screen.getByTestId('security-change-pin')).toBeInTheDocument()
    expect(screen.queryByTestId('security-set-pin')).toBeNull()
  })
})

describe('LockScreen edge cases', () => {
  function settingsWith(security: Partial<Settings['security']>): Settings {
    return { ...structuredClone(SETTINGS), security: { ...SETTINGS.security, appLock: true, ...security } }
  }

  it('clears the shared attempt count when the fingerprint unlocks', async () => {
    resetLockGuard(createAttemptGuard())
    lockGuard().recordFailure()
    lockGuard().recordFailure()
    biometricMock.getBiometricAvailability.mockResolvedValue({ available: true, kind: 'fingerprint' })
    biometricMock.authenticateBiometric.mockResolvedValue({ ok: true })
    const onUnlocked = vi.fn()
    const result = await renderWithProviders(<LockScreen scope="me" onUnlocked={onUnlocked} />, { settings: settingsWith({ biometric: true }) })
    closers.push(() => result.db.close())
    fireEvent.click(await screen.findByTestId('lock-biometric'))
    await waitFor(() => expect(onUnlocked).toHaveBeenCalled())
    expect(lockGuard().state().failures).toBe(0)
  })

  it('says so when no PIN is stored instead of offering a keypad that can never open', async () => {
    pinMock.hasPin.mockResolvedValue(false)
    const result = await renderWithProviders(<LockScreen scope="app" />, { settings: settingsWith({}) })
    closers.push(() => result.db.close())
    expect(await screen.findByTestId('lock-no-pin')).toHaveTextContent('No PIN is set on this device')
  })
})

describe('Security settings: fingerprint reason contrast', () => {
  it('shows why fingerprint is unavailable in readable text, not the faint disabled colour', async () => {
    const result = await renderWithProviders(<SecuritySettingsSection />)
    closers.push(() => result.db.close())
    const reason = await screen.findByTestId('fingerprint-reason')
    expect(reason).toHaveTextContent('Available only in the Android app.')
    // The reason sets its own colour, so the row's faint disabled colour never reaches the words.
    expect(reason.className).toContain('text-text-muted')
    expect(reason.className).not.toContain('text-disabled-fg')
  })
})
