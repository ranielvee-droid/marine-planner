import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getSetting, patchSetting } from '@/data/repositories'
import { resetLockStore, useLockStore } from '@/data/security'
import { useToastStore } from '@/design/components'
import { resetLockGuard } from '@/features/lock/guard'
import { biometricMock, pinMock, resetSecurityMocks } from '@/features/lock/__tests__/mocks'
import { makeTestDb, renderWithProviders } from '@/test/utils'

import SecuritySettingsSection from './SecuritySettingsSection'

vi.mock('@/data/security/pin', async (importOriginal) => {
  const { pinMock: mock } = await import('@/features/lock/__tests__/mocks')
  return { ...(await importOriginal<object>()), ...mock }
})
vi.mock('@/data/security/biometric', async (importOriginal) => {
  const { biometricMock: mock } = await import('@/features/lock/__tests__/mocks')
  return { ...(await importOriginal<object>()), ...mock }
})

let closers: (() => Promise<void>)[] = []
async function show(security: Parameters<typeof patchSetting<'security'>>[2] = {}) {
  const db = await makeTestDb()
  await patchSetting(db, 'security', security)
  const result = await renderWithProviders(<SecuritySettingsSection />, { db })
  closers.push(() => db.close())
  await waitFor(() => expect(screen.queryByTestId('security-loading')).toBeNull())
  return result
}

const toggle = (name: string): HTMLElement => screen.getByRole('switch', { name })
function typePin(pin: string, root: HTMLElement = document.body): void {
  for (const digit of pin) fireEvent.click(within(root).getByRole('button', { name: digit }))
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

describe('SecuritySettingsSection', () => {
  it('turns app lock on with an existing PIN and writes the setting', async () => {
    const { db } = await show()
    fireEvent.click(toggle('App lock'))
    await waitFor(async () => expect((await getSetting(db, 'security')).appLock).toBe(true))
    expect(toggle('App lock')).toHaveAttribute('aria-checked', 'true')
  })

  it('writes the Me lock and the auto-lock delay', async () => {
    const { db } = await show()
    fireEvent.click(toggle('Lock Me section'))
    fireEvent.click(screen.getByRole('radio', { name: '15 min' }))
    await waitFor(async () => {
      const security = await getSetting(db, 'security')
      expect(security.meLock).toBe(true)
      expect(security.autoLockMinutes).toBe(15)
    })
    fireEvent.click(screen.getByRole('radio', { name: 'At once' }))
    await waitFor(async () => expect((await getSetting(db, 'security')).autoLockMinutes).toBe(0))
  })

  it('without a PIN: PIN row first with a Due placard, lock switches disabled with "Set a PIN first"', async () => {
    pinMock.hasPin.mockResolvedValue(false)
    await show()
    const setRow = screen.getByTestId('security-set-pin')
    expect(within(setRow).getByText('No PIN set')).toBeInTheDocument()
    // A configuration fact: the neutral tag, never the amber Due placard.
    expect(within(setRow).getByText('No PIN set').closest('[data-tag]')).not.toBeNull()
    expect(setRow.querySelector('[data-status]')).toBeNull()
    // The PIN row comes before the lock switches in reading order.
    expect(setRow.compareDocumentPosition(toggle('App lock')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(toggle('App lock')).toHaveAttribute('aria-disabled', 'true')
    expect(toggle('Lock Me section')).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByTestId('applock-reason')).toHaveTextContent('Set a PIN first')
    expect(screen.getByTestId('melock-reason')).toHaveTextContent('Set a PIN first')
  })

  it('sets a PIN from the PIN row, then the lock switches can be turned on', async () => {
    pinMock.hasPin.mockResolvedValue(false)
    const { db } = await show()
    fireEvent.click(screen.getByTestId('security-set-pin'))
    const sheet = await screen.findByRole('dialog', { name: 'Set a PIN' })
    typePin('3947', sheet)
    fireEvent.click(within(sheet).getByTestId('pin-submit'))
    typePin('3947', sheet)
    fireEvent.click(within(sheet).getByTestId('pin-submit'))
    await waitFor(() => expect(pinMock.setPin).toHaveBeenCalledWith('3947'))
    await waitFor(() => expect(toggle('App lock')).not.toHaveAttribute('aria-disabled'))
    expect(screen.queryByTestId('applock-reason')).toBeNull()
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(toggle('App lock'))
    await waitFor(async () => expect((await getSetting(db, 'security')).appLock).toBe(true))
  })

  it('requires the PIN to turn app lock off', async () => {
    const { db } = await show({ appLock: true })
    fireEvent.click(toggle('App lock'))
    const sheet = await screen.findByRole('dialog', { name: 'Enter your PIN to turn off app lock' })
    expect((await getSetting(db, 'security')).appLock).toBe(true)
    typePin('1111', sheet)
    fireEvent.click(within(sheet).getByTestId('pin-submit'))
    expect(await within(sheet).findByTestId('pin-wrong')).toBeInTheDocument()
    typePin('2580', sheet)
    fireEvent.click(within(sheet).getByTestId('pin-submit'))
    await waitFor(async () => expect((await getSetting(db, 'security')).appLock).toBe(false))
  })

  it('removes the PIN only after confirming it, and turns every lock off', async () => {
    useLockStore.getState().lock('me')
    const { db } = await show({ appLock: true, meLock: true })
    fireEvent.click(screen.getByText('Remove PIN'))
    const sheet = await screen.findByRole('dialog', { name: 'Enter your PIN to remove it' })
    typePin('2580', sheet)
    fireEvent.click(within(sheet).getByTestId('pin-submit'))
    await waitFor(() => expect(pinMock.clearPin).toHaveBeenCalled())
    await waitFor(async () => {
      const security = await getSetting(db, 'security')
      expect(security).toMatchObject({ appLock: false, meLock: false, biometric: false })
    })
    expect(useLockStore.getState().locked.me).toBe(false)
    expect(await screen.findByText('Set a PIN')).toBeInTheDocument()
  })

  it('disables the fingerprint toggle with the reason when the sensor is unavailable', async () => {
    await show()
    await waitFor(() => expect(toggle('Fingerprint')).toHaveAttribute('aria-disabled', 'true'))
    expect(screen.getByText('Available only in the Android app.')).toBeInTheDocument()
  })

  it('turns fingerprint on only after one successful prompt', async () => {
    biometricMock.getBiometricAvailability.mockResolvedValue({ available: true, kind: 'fingerprint' })
    biometricMock.authenticateBiometric.mockResolvedValueOnce({ ok: false, code: 'authenticationFailed', message: 'x', cancelled: false })
    const { db } = await show()
    await waitFor(() => expect(toggle('Fingerprint')).not.toHaveAttribute('aria-disabled'))
    fireEvent.click(toggle('Fingerprint'))
    expect(await screen.findByText('Fingerprint not recognised. Try again or use your PIN.')).toBeInTheDocument()
    expect((await getSetting(db, 'security')).biometric).toBe(false)
    biometricMock.authenticateBiometric.mockResolvedValueOnce({ ok: true })
    fireEvent.click(toggle('Fingerprint'))
    await waitFor(async () => expect((await getSetting(db, 'security')).biometric).toBe(true))
  })

  it('shows database encryption as a disabled row with the on-device verification notice and the device-only sentence', async () => {
    await show()
    expect(toggle('Encrypt database')).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText('Verify on device')).toBeInTheDocument()
    expect(screen.getByText(/switched on after it has been verified on a real phone/)).toBeInTheDocument()
    expect(screen.getByText('Your PIN is stored only on this device and is not included in backups.')).toBeInTheDocument()
  })

  it('shows a designed error with Retry when the PIN state cannot be read', async () => {
    pinMock.hasPin.mockRejectedValueOnce(new Error('prefs'))
    await show()
    expect(await screen.findByText('The PIN state could not be read.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('Change PIN')).toBeInTheDocument()
  })
})
