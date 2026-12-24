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
  it('shows the contract, the figures, today, what needs action and the backup, with calm empty states', async () => {
    await seedPerson(db)
    await renderWithProviders(<DashboardScreen />, { db })
    await screen.findByTestId('home-today')
    await screen.findByTestId('home-rest')
    // The clocks are Readouts: the label sits under the ledger line, after the figure.
    const utc = screen.getByTestId('home-clock-utc')
    expect(utc).toHaveAttribute('data-readout')
    expect(utc).toHaveAccessibleName('UTC')
    const order = Array.from(document.querySelectorAll('section[data-testid^="home-"][aria-labelledby]')).map((el) => el.getAttribute('data-testid'))
    expect(order).toEqual(['home-contract', 'home-today', 'home-attention', 'home-rest', 'home-backup'])
    // The three figures sit between the contract and today; a zero is a white tile, not a colour.
    const tiles = screen.getByTestId('home-tiles')
    expect(screen.getByTestId('home-contract').compareDocumentPosition(tiles) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(tiles.compareDocumentPosition(screen.getByTestId('home-today')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('home-overdue-count')).toHaveTextContent('0'))
    for (const id of ['home-overdue-count', 'home-expiring-count', 'home-jobs-count']) expect(screen.getByTestId(id)).toHaveAttribute('data-tone', 'plain')
    expect(screen.getByTestId('home-attention-ok')).toBeInTheDocument()
    // Rest hours starts with what it does and one way in; the old "Coming in an app update" note is gone.
    expect(within(screen.getByTestId('home-rest')).getByRole('button', { name: 'Start your record' })).toBeInTheDocument()
    expect(screen.queryByText(/app update/)).toBeNull()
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
    expect(screen.getByTestId('home-contract-day')).toHaveTextContent('Day 11 of 30, sign-on day counted')
  })

  it('the blue contract card shows the ship, the days left and the day, and the whole card opens Ship', async () => {
    await seedAssignment(db, { signOnDate: addDaysYmd(today, -45)!, contractMonths: null, plannedSignOffDate: addDaysYmd(today, 137)! })
    const { router } = await renderWithProviders(<DashboardScreen />, { db })
    expect(await screen.findByTestId('home-contract-days')).toHaveTextContent('137')
    const card = screen.getByTestId('home-contract')
    expect(card).toHaveAttribute('data-surface', 'hero')
    // Well inside the contract there is no status placard: nothing is due.
    expect(card.querySelector('[data-status]')).toBeNull()
    expect(screen.getByTestId('home-contract-day')).toHaveTextContent('Day 46 of 182')
    expect(within(card).getByRole('progressbar')).toHaveAttribute('aria-valuetext', expect.stringContaining('Day 46 of 182'))
    // Open grammar: the card itself is the one target.
    expect(within(card).queryByRole('button')).toBeNull()
    expect(card).toHaveAttribute('role', 'button')
    fireEvent.click(card)
    await waitFor(() => expect(router.state.location.pathname).toBe('/ship'))
  })

  it('tags the next watch and changes ship time from the Ship time readout', async () => {
    const contract = await seedAssignment(db, { signOnDate: addDaysYmd(today, -10)!, contractMonths: 6 })
    // One 1-minute block: whatever the real clock says, it is either being stood or next.
    await upsertWatchSchedule(db, { assignmentId: contract.id, pattern: 'custom', blocks: [{ startMin: 0, endMin: 1 }] })
    await renderWithProviders(<DashboardScreen />, { db })
    const watches = await screen.findByTestId('home-watches')
    const block = watches.querySelector('li')!
    expect(block.hasAttribute('data-active') || block.hasAttribute('data-next')).toBe(true)
    // "Next" is the word alone: the kit's Next tag glyph is an arrow, which reads as an action (craft rule D1).
    if (block.hasAttribute('data-next')) {
      const word = within(block).getByText('Next')
      expect(word).toHaveAttribute('data-next-word')
      expect(word.querySelector('svg')).toBeNull()
    }
    expect(watches.querySelector('[data-status="neutral"]')).toBeNull()

    const edit = screen.getByTestId('home-ship-time')
    expect(edit.tagName).toBe('BUTTON')
    expect(edit).toHaveAccessibleName(/^Change ship time, now /)
    fireEvent.click(edit)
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
    const button = await screen.findByTestId('home-backup-now')
    // One primary per view: Back up now is tonal on Home.
    expect(button).toHaveAttribute('data-variant', 'tonal')
    expect(document.querySelectorAll('[data-testid="dashboard"] [data-variant="primary"]')).toHaveLength(0)
    fireEvent.click(button)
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

  it('shows the USB-C reminder when due and "Mark as copied" stores lastReminderAt', async () => {
    await seedPerson(db)
    await patchSetting(db, 'backup', { lastReminderAt: '2026-01-01T00:00:00.000Z' })
    useShellStore.getState().setBackupReminder(true)
    await renderWithProviders(<DashboardScreen />, { db })
    const reminder = await screen.findByTestId('home-backup-reminder')
    fireEvent.click(within(reminder).getByRole('button', { name: 'Mark as copied' }))
    await waitFor(async () => expect((await getSetting(db, 'backup')).lastReminderAt).not.toBe('2026-01-01T00:00:00.000Z'))
    expect(useShellStore.getState().backupReminder).toBe(false)
    await waitFor(() => expect(screen.queryByTestId('home-backup-reminder')).toBeNull())
  })
})
