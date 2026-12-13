import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetLockStore } from '@/data/security'
import { useToastStore } from '@/design/components'
import { getSetting } from '@/data/repositories'
import { renderWithProviders } from '@/test/utils'

import { resetLockGuard } from '../guard'
import { SetPinFlow } from '../SetPinFlow'
import SetPinScreen from '../SetPinScreen'
import { biometricMock, pinMock, resetSecurityMocks } from './mocks'

vi.mock('@/data/security/pin', async (importOriginal) => {
  const { pinMock: mock } = await import('./mocks')
  return { ...(await importOriginal<object>()), ...mock }
})
vi.mock('@/data/security/biometric', async (importOriginal) => {
  const { biometricMock: mock } = await import('./mocks')
  return { ...(await importOriginal<object>()), ...mock }
})

function typePin(pin: string): void {
  for (const digit of pin) fireEvent.click(screen.getByRole('button', { name: digit }))
}
const submit = (): void => {
  fireEvent.click(screen.getByTestId('pin-submit'))
}
const step = (): string | null => screen.getByTestId('set-pin-flow').getAttribute('data-step')

let closers: (() => Promise<void>)[] = []
async function showFlow(props: Partial<Parameters<typeof SetPinFlow>[0]> = {}) {
  const onDone = vi.fn()
  const onCancel = vi.fn()
  const result = await renderWithProviders(<SetPinFlow onDone={onDone} onCancel={onCancel} {...props} />)
  closers.push(() => result.db.close())
  return { onDone, onCancel, ...result }
}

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

describe('SetPinFlow', () => {
  it('asks for the PIN twice, saves it, raises a success toast and finishes', async () => {
    const { onDone } = await showFlow()
    typePin('3947')
    expect(screen.getByTestId('setpin-strong')).toBeInTheDocument()
    submit()
    expect(step()).toBe('confirm')
    typePin('3947')
    submit()
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ biometric: false }))
    expect(pinMock.setPin).toHaveBeenCalledWith('3947')
    expect(useToastStore.getState().toasts.map((t) => t.message)).toContain('PIN saved')
  })

  it('starts again with a clear message when the confirmation does not match, and saves nothing', async () => {
    const { onDone } = await showFlow()
    typePin('3947')
    submit()
    typePin('3948')
    submit()
    await waitFor(() => expect(step()).toBe('enter'))
    expect(screen.getByTestId('setpin-mismatch')).toHaveTextContent('The PINs do not match')
    expect(pinMock.setPin).not.toHaveBeenCalled()
    expect(onDone).not.toHaveBeenCalled()
  })

  it('warns about easy PINs but still accepts them', async () => {
    const { onDone } = await showFlow()
    typePin('1234')
    expect(screen.getByTestId('setpin-weak')).toHaveTextContent('Easy to guess')
    submit()
    typePin('1234')
    submit()
    await waitFor(() => expect(onDone).toHaveBeenCalled())
  })

  it('refuses fewer than 4 digits with an error instead of a disabled button', async () => {
    await showFlow()
    typePin('12')
    submit()
    expect(await screen.findByText('Use at least 4 digits.')).toBeInTheDocument()
    expect(step()).toBe('enter')
  })

  it('cancels safely before saving', async () => {
    const { onCancel } = await showFlow()
    typePin('3947')
    submit()
    fireEvent.click(screen.getByTestId('setpin-cancel'))
    expect(onCancel).toHaveBeenCalled()
    expect(pinMock.setPin).not.toHaveBeenCalled()
  })

  it('offers fingerprint after saving and turns it on only after one successful prompt', async () => {
    biometricMock.getBiometricAvailability.mockResolvedValue({ available: true, kind: 'fingerprint' })
    biometricMock.authenticateBiometric.mockResolvedValue({ ok: true })
    const { onDone } = await showFlow()
    await waitFor(() => expect(biometricMock.getBiometricAvailability).toHaveBeenCalled())
    typePin('3947')
    submit()
    typePin('3947')
    submit()
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on fingerprint' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ biometric: true }))
    expect(biometricMock.authenticateBiometric).toHaveBeenCalledTimes(1)
  })

  it('in change mode asks for the current PIN before a new one', async () => {
    await showFlow({ mode: 'change' })
    expect(step()).toBe('current')
    typePin('2580')
    submit()
    await waitFor(() => expect(step()).toBe('enter'))
    expect(pinMock.verifyPin).toHaveBeenCalledWith('2580')
  })
})

describe('SetPinScreen (/onboarding/pin)', () => {
  it('turns app lock on after a new PIN and goes to ?next', async () => {
    pinMock.hasPin.mockResolvedValue(false)
    const { db, router } = await renderWithProviders(<SetPinScreen />, { route: '/onboarding/pin?next=/me' })
    closers.push(() => db.close())
    await screen.findByTestId('set-pin-flow')
    typePin('3947')
    submit()
    typePin('3947')
    submit()
    await waitFor(() => expect(router.state.location.pathname).toBe('/me'))
    expect((await getSetting(db, 'security')).appLock).toBe(true)
  })
})
