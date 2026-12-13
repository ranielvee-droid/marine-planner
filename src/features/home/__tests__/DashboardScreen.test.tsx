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
    expect(order).toEqual(['home-today', 'home-contract', 'home-overdue', 'home-expiring', 'home-backup', 'home-quick', 'home-later'])
    // Zero is one OK placard and one line, never a big "0".
    expect(await screen.findByTestId('home-overdue-ok')).toHaveTextContent('OK')
    expect(screen.getByTestId('home-expiring-ok')).toHaveTextContent('OK')
    expect(screen.queryByTestId('home-overdue-count')).toBeNull()
    expect(screen.getByText('No certificates or tasks overdue')).toBeInTheDocument()
    expect(screen.getByText('No certificates or tasks due in the next 3 months')).toBeInTheDocument()
    expect(within(screen.getByTestId('home-later')).getByText('Rest hours')).toBeInTheDocument()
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
    expect(within(watches).getByText('On watch')).toBeInTheDocument()
    // Sign-on day counted, the same rule as Me > Sea service: 10 days ago is day 11.
    expect(screen.getByTestId('home-contract-day')).toHaveTextContent('Day 11 of 30 (sign-on day counted)')
  })

  it('shows "On contract" as a neutral Anchor badge, not a green OK placard', async () => {
    await seedAssignment(db, { signOnDate: addDaysYmd(today, -45)!, contractMonths: null, plannedSignOffDate: addDaysYmd(today, 137)! })
    await renderWithProviders(<DashboardScreen />, { db })
    const badge = await screen.findByTestId('home-contract-on')
    expect(badge).toHaveTextContent('On contract')
    expect(badge.getAttribute('data-status')).toBeNull()
    expect(screen.getByTestId('home-contract-day')).toHaveTextContent('Day 46 of 182')
  })

  it('tags the next watch and changes ship time from the Ship time readout', async () => {
    const contract = await seedAssignment(db, { signOnDate: addDaysYmd(today, -10)!, contractMonths: 6 })
    // One 1-minute block: whatever the real clock says, it is either being stood or next.
    await upsertWatchSchedule(db, { assignmentId: contract.id, pattern: 'custom', blocks: [{ startMin: 0, endMin: 1 }] })
    await renderWithProviders(<DashboardScreen />, { db })
    const watches = await screen.findByTestId('home-watches')
    const block = watches.querySelector('li')!
    expect(block.hasAttribute('data-active') || block.hasAttribute('data-next')).toBe(true)

    fireEvent.click(screen.getByTestId('home-ship-time'))
    const sheet = await screen.findByTestId('ship-time-sheet')
    expect(within(sheet).getByTestId('ship-time-offset')).toHaveTextContent('UTC+00:00')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Retard 1 h' }))
    expect(within(sheet).getByTestId('ship-time-offset')).toHaveTextContent('UTC\u221201:00')
    await waitFor(async () => expect((await getSetting(db, 'time')).zoneOffsetMinutes).toBe(-60))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Advance 30 min' }))
    await waitFor(async () => expect((await getSetting(db, 'time')).zoneOffsetMinutes).toBe(-30))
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
