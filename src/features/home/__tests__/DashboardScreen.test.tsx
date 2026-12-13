import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetShellStore, useShellStore } from '@/app/shellStore'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { addBackupLog, getSetting, patchSetting, upsertWatchSchedule } from '@/data/repositories'
import { useToastStore } from '@/design/components'
import { addDaysYmd, todayYmd } from '@/domain/ymd'
import { makeTestDb, renderWithProviders, seedAssignment, seedPerson } from '@/test/utils'

const backupNow = vi.fn()
vi.mock('@/data/backup', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createBackupService: () => ({ backupNow }),
}))

const { default: DashboardScreen } = await import('../DashboardScreen')

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
  backupNow.mockReset()
  resetShellStore()
  useToastStore.setState({ toasts: [] })
})
afterEach(async () => {
  cleanup()
  await db.close()
})

const today = todayYmd(new Date(), 'utc')

describe('DashboardScreen', () => {
  it('shows the cards in the owner order with calm empty states', async () => {
    await seedPerson(db)
    await renderWithProviders(<DashboardScreen />, { db })
    await screen.findByTestId('home-today')
    const order = Array.from(document.querySelectorAll('[data-testid^="home-"][aria-labelledby]')).map((el) => el.getAttribute('data-testid'))
    expect(order).toEqual(['home-today', 'home-overdue', 'home-expiring', 'home-rest', 'home-contract', 'home-backup', 'home-quick'])
    expect(await screen.findByText('Nothing overdue')).toBeInTheDocument()
    expect(screen.getByText('Nothing due in the next 3 months.')).toBeInTheDocument()
    expect(screen.getByText('No current contract')).toBeInTheDocument()
    expect(screen.getByText('No watch schedule')).toBeInTheDocument()
    expect(await screen.findByText('Never backed up')).toBeInTheDocument()
  })

  it('counts down the contract and marks the watch being stood', async () => {
    const contract = await seedAssignment(db, { signOnDate: addDaysYmd(today, -10)!, contractMonths: null, plannedSignOffDate: addDaysYmd(today, 20)! })
    await upsertWatchSchedule(db, { assignmentId: contract.id, pattern: 'custom', blocks: [{ startMin: 0, endMin: 1440 }] })
    await renderWithProviders(<DashboardScreen />, { db })
    expect(await screen.findByTestId('home-contract-days')).toHaveTextContent('20')
    expect(screen.getByText('Sign-off in 20 d')).toBeInTheDocument()
    const watches = screen.getByTestId('home-watches')
    expect(within(watches).getByText('On watch now')).toBeInTheDocument()
  })

  it('backs up on demand and confirms with a toast', async () => {
    await seedPerson(db)
    backupNow.mockResolvedValue({})
    await renderWithProviders(<DashboardScreen />, { db })
    fireEvent.click(await screen.findByTestId('home-backup-now'))
    await waitFor(() => expect(backupNow).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(useToastStore.getState().toasts[0]).toMatchObject({ kind: 'success', message: 'Backup saved' }))
  })

  it('reports a failed backup as an error toast with Retry', async () => {
    await seedPerson(db)
    backupNow.mockRejectedValue(new Error('disk full'))
    await renderWithProviders(<DashboardScreen />, { db })
    fireEvent.click(await screen.findByTestId('home-backup-now'))
    await waitFor(() => expect(useToastStore.getState().toasts[0]).toMatchObject({ kind: 'error', action: { label: 'Retry' } }))
  })

  it('shows a recent backup as OK', async () => {
    await seedPerson(db)
    await addBackupLog(db, { kind: 'auto', at: new Date(Date.now() - 3_600_000).toISOString() })
    await renderWithProviders(<DashboardScreen />, { db })
    expect(await screen.findByTestId('home-backup-status')).toHaveTextContent('Backed up')
  })

  it('shows the USB-C reminder when due and "Done" stores lastReminderAt', async () => {
    await seedPerson(db)
    await patchSetting(db, 'backup', { lastReminderAt: '2026-01-01T00:00:00.000Z' })
    useShellStore.getState().setBackupReminder(true)
    await renderWithProviders(<DashboardScreen />, { db })
    const reminder = await screen.findByTestId('home-backup-reminder')
    fireEvent.click(within(reminder).getByRole('button', { name: 'Done' }))
    await waitFor(async () => expect((await getSetting(db, 'backup')).lastReminderAt).not.toBe('2026-01-01T00:00:00.000Z'))
    expect(useShellStore.getState().backupReminder).toBe(false)
    await waitFor(() => expect(screen.queryByTestId('home-backup-reminder')).toBeNull())
  })
})
