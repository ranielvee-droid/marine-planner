import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { createSeaServiceEntry, getAllSettings, getSetting, listSeaServiceEntries, patchSetting, updateAssignment } from '@/data/repositories'
import { addDaysYmd } from '@/domain/ymd'
import { todayYmd } from '@/lib/dates'
import { makeTestDb, seedAssignment, seedPerson } from '@/test/utils'

import { renderMe } from './renderMe'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  cleanup()
  await db.close()
})

async function pastService() {
  // Contract: 2025-01-01..2025-01-31 = 31 d as Third Officer.
  const a = await seedAssignment(db, { signOnDate: '2025-01-01', contractMonths: 1, rank: 'Third Officer' })
  await updateAssignment(db, a.id, { signOffDate: '2025-01-31', isCurrent: false })
  // Manual: 2024-01-01..2024-01-10 = 10 d as Deck Cadet.
  await createSeaServiceEntry(db, { personId: a.personId, vesselName: 'MV Sample Trader', vesselType: 'Bulk carrier', grt: 32500, kw: 9480, rank: 'Deck Cadet', signOnDate: '2024-01-01', signOffDate: '2024-01-10' })
  return a
}

describe('Sea service', () => {
  it('totals contracts and manual entries by rank (inclusive days)', async () => {
    await pastService()
    await renderMe(db, '/me/sea-service')
    expect(await screen.findByTestId('me-service-total')).toHaveTextContent('41')
    const ranks = screen.getAllByTestId('me-rank-row')
    expect(ranks[0]).toHaveTextContent('Third Officer')
    expect(ranks[0]).toHaveTextContent('31d')
    expect(ranks[0]).toHaveTextContent('Counts toward target')
    expect(ranks[1]).toHaveTextContent('Deck Cadet')
    expect(ranks[1]).toHaveTextContent('10d')
    const list = screen.getByTestId('me-service-list')
    expect(within(list).getByText('MV Sample Trader')).toBeInTheDocument()
    // Grouped figures before their units, never "GRT 32500 9480kW".
    // Separate facts (a list), never joined with " · " (craft rule D2).
    const measures = within(within(list).getByTestId('me-period-measures')).getAllByRole('listitem')
    expect(measures.map((item) => item.textContent?.replace(/\s+/g, ' '))).toEqual(['32,500 GRT', '9,480 kW'])
    expect(list).not.toHaveTextContent('·')
    expect(within(list).getByText('Added by hand')).toBeInTheDocument()
  })

  it('without a target shows "Set your target" and explains it, no figure invented', async () => {
    await pastService()
    await renderMe(db, '/me/sea-service')
    const card = await screen.findByTestId('me-target-unset')
    expect(within(card).getByText(/company or MARINA/)).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Set your target' })).toBeInTheDocument()
    expect(screen.queryByRole('progressbar', { name: /target/ })).toBeNull()
  })

  it('with a target shows the remaining days and a progress bar; the target is editable', async () => {
    await pastService()
    await patchSetting(db, 'seaService', { targetMonths: 2 })
    await renderMe(db, '/me/sea-service', await getAllSettings(db))
    // 2 months = 60.875 d; 31 d counted (Third Officer) → 30 d to go.
    expect(await screen.findByTestId('me-target-remaining')).toHaveTextContent('30')
    expect(screen.getByRole('progressbar', { name: /target/ })).toHaveAttribute('aria-valuenow', '31')
    fireEvent.click(screen.getByTestId('me-target-edit'))
    const months = await screen.findByTestId('me-target-months')
    fireEvent.change(months, { target: { value: '1' } })
    fireEvent.blur(months)
    await waitFor(async () => expect((await getSetting(db, 'seaService')).targetMonths).toBe(1))
    await waitFor(() => expect(screen.getByTestId('me-target-remaining')).toHaveTextContent('0'))
    expect(screen.getByText('Target reached')).toBeInTheDocument()
  })

  it('edits the counting ranks', async () => {
    await pastService()
    await renderMe(db, '/me/sea-service')
    fireEvent.click(await screen.findByTestId('me-target-set'))
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Third Officer' }))
    await waitFor(async () => expect((await getSetting(db, 'seaService')).countingRanks).not.toContain('Third Officer'))
    fireEvent.change(screen.getByTestId('me-target-rank-input'), { target: { value: 'Deck Cadet' } })
    fireEvent.click(screen.getByTestId('me-target-rank-add'))
    await waitFor(async () => expect((await getSetting(db, 'seaService')).countingRanks).toContain('Deck Cadet'))
  })

  it('warns about overlapping periods with icon and word', async () => {
    const a = await pastService()
    await createSeaServiceEntry(db, { personId: a.personId, vesselName: 'MV Overlap Sample', rank: 'Third Officer', signOnDate: '2025-01-20', signOffDate: '2025-02-05' })
    await renderMe(db, '/me/sea-service')
    const notice = await screen.findByTestId('me-service-overlaps')
    expect(notice).toHaveTextContent('Overlapping service')
    expect(notice).toHaveTextContent(/overlap by 12 days/)
    const chips = screen.getAllByText('Overlap')
    expect(chips.length).toBe(2)
    expect(chips[0]!.closest('[data-status="due"]')?.querySelector('svg')).not.toBeNull()
    // Counted once: 31 + 10 + (5 Feb − 1 Feb + 1 = 5) = 46.
    expect(screen.getByTestId('me-service-total')).toHaveTextContent('46')
  })

  it('adds service from the "Service periods" header', async () => {
    await pastService()
    await renderMe(db, '/me/sea-service')
    const add = await screen.findByTestId('me-service-add')
    expect(add).toHaveAttribute('data-variant', 'tonal')
    expect(add.closest('section')).toHaveAccessibleName('Service periods')
  })

  it('says "Not started yet" for a contract that starts after today, and counts nothing for it', async () => {
    const start = addDaysYmd(todayYmd((await getAllSettings(db)).time.zoneOffsetMinutes), 20)!
    await seedAssignment(db, { signOnDate: start, contractMonths: 6 })
    await renderMe(db, '/me/sea-service')
    const row = await screen.findByTestId('me-period-assignment')
    expect(row).toHaveTextContent('Not started yet')
    expect(screen.getByTestId('me-service-total')).toHaveTextContent('0')
  })

  it("rejects a sign-off after today with the domain's rule", async () => {
    const person = await seedPerson(db)
    const today = todayYmd((await getAllSettings(db)).time.zoneOffsetMinutes)
    const entry = await createSeaServiceEntry(db, { personId: person.id, vesselName: 'MV Future Sample', rank: 'Third Officer', signOnDate: addDaysYmd(today, -10)!, signOffDate: addDaysYmd(today, 5)! })
    await renderMe(db, '/me/sea-service')
    fireEvent.click(await screen.findByText('MV Future Sample'))
    const sheet = await screen.findByTestId('me-entry-sheet')
    expect(within(sheet).getByText("Sign-off can't be after today.")).toBeInTheDocument()
    expect(entry.id).toBeTruthy()
  })

  it('adds a manual past entry and the totals change', async () => {
    const person = await seedPerson(db)
    await renderMe(db, '/me/sea-service')
    expect(await screen.findByTestId('me-service-total')).toHaveTextContent('0')
    fireEvent.click(screen.getByTestId('me-service-add'))
    const vessel = await screen.findByTestId('me-entry-sheet-vesselName')
    fireEvent.change(vessel, { target: { value: 'MV Added Sample' } })
    fireEvent.blur(vessel)
    await waitFor(async () => expect(await listSeaServiceEntries(db, person.id)).toHaveLength(1))
    const id = (await listSeaServiceEntries(db, person.id))[0]!.id
    // Dates through the repository (the picker is covered by the kit's tests); the screen follows.
    const { updateSeaServiceEntry } = await import('@/data/repositories')
    await updateSeaServiceEntry(db, id, { rank: 'Third Officer', signOnDate: '2024-03-01', signOffDate: '2024-03-30' })
    cleanup()
    await renderMe(db, '/me/sea-service')
    expect(await screen.findByTestId('me-service-total')).toHaveTextContent('30')
  })
})
