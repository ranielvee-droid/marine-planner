import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { createCertificate } from '@/data/repositories'
import { lockStore, resetLockStore } from '@/data/security'
import { addDaysYmd, todayYmd } from '@/domain/ymd'
import { makeTestDb, renderWithProviders, seedPerson } from '@/test/utils'

import DashboardRoute from '../DashboardRoute'

let db: SqlJsDatabase
beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  cleanup()
  resetLockStore()
  await db.close()
})

const today = todayYmd(new Date(), 'utc')

describe('Home with the certificate register wired in', () => {
  it('shows expired and expiring documents by type label, each linking to its detail', async () => {
    const person = await seedPerson(db)
    const aff = await createCertificate(db, {
      personId: person.id,
      typeKey: 'aff',
      number: 'AFF-1',
      issueDate: '2020-01-01',
      expiryDate: addDaysYmd(today, -12) ?? today,
    })
    const medical = await createCertificate(db, {
      personId: person.id,
      typeKey: 'medical',
      number: 'MED-1',
      issueDate: '2026-01-01',
      expiryDate: addDaysYmd(today, 20) ?? today,
    })
    await renderWithProviders(<DashboardRoute />, { db })
    const overdue = await screen.findByTestId('home-overdue-item')
    expect(overdue).toHaveTextContent('Advanced fire fighting (AFF)')
    expect(within(overdue).getByRole('link')).toHaveAttribute('href', `/me/certificates/${aff.id}`)
    const expiring = await screen.findByTestId('home-expiring-item')
    expect(expiring).toHaveTextContent('Medical certificate (PEME)')
    expect(within(expiring).getByRole('link')).toHaveAttribute('href', `/me/certificates/${medical.id}`)
  })

  it('uses the register words with days, and says each count once', async () => {
    const person = await seedPerson(db)
    await createCertificate(db, { personId: person.id, typeKey: 'aff', number: 'AFF-1', issueDate: '2020-01-01', expiryDate: addDaysYmd(today, -12) ?? today })
    await createCertificate(db, {
      personId: person.id,
      typeKey: 'medical',
      number: 'MED-1',
      issueDate: '2026-01-01',
      expiryDate: addDaysYmd(today, 20) ?? today,
    })
    await renderWithProviders(<DashboardRoute />, { db })
    const overdueItem = await screen.findByTestId('home-overdue-item')
    expect(within(overdueItem).getByText('Expired 12 d ago')).toBeInTheDocument()
    expect(within(screen.getByTestId('home-expiring-item')).getByText('Expires in 20 d')).toBeInTheDocument()
    // No dot joiners anywhere on the tiles (craft rule D2).
    expect(screen.getByTestId('home-overdue').textContent).not.toContain('·')
    // The figure is the count; the tile title names the state, so there is no tile-level placard repeating it.
    const overdue = screen.getByTestId('home-overdue')
    // The count is a Readout: the figure, then its label under the ledger line.
    const count = within(overdue).getByTestId('home-overdue-count')
    expect(count).toHaveAttribute('data-readout')
    expect(count).toHaveTextContent('1')
    expect(count).toHaveAccessibleName('Item needs action now')
    expect(within(overdue).queryByText('Overdue', { selector: '[data-status] span' })).toBeNull()
    expect(within(overdue).queryByText(/\d+ overdue/i)).toBeNull()
    const expiring = screen.getByTestId('home-expiring')
    expect(within(expiring).queryByText('Expiring soon', { selector: '[data-status] span' })).toBeNull()
    expect(expiring.textContent).not.toMatch(/\bdue\b/i)
  })

  it('says "Nothing tracked yet" (not a green OK) while nothing is tracked, and links to add a document only', async () => {
    await seedPerson(db)
    await renderWithProviders(<DashboardRoute />, { db })
    expect(await screen.findByTestId('home-overdue-none')).toHaveTextContent('Nothing tracked yet')
    expect(screen.getByTestId('home-overdue-none')).toHaveAttribute('data-status', 'info')
    expect(screen.getByTestId('home-expiring-none')).toHaveTextContent('Nothing tracked yet')
    expect(screen.queryByTestId('home-overdue-ok')).toBeNull()
    expect(screen.queryByTestId('home-expiring-ok')).toBeNull()
    // One link, on the first tile only.
    const links = screen.getAllByRole('link', { name: 'Add your first document' })
    expect(links).toHaveLength(1)
    expect(links[0]).toHaveAttribute('href', '/me/certificates/new')
    expect(screen.queryByRole('link', { name: /equipment/i })).toBeNull()
    expect(screen.queryByTestId('home-add-equipment')).toBeNull()
    expect(screen.getByTestId('home-overdue')).toHaveTextContent('Expired documents show here once you add them.')
  })

  it('shows OK once documents exist and none is expired or expiring', async () => {
    const person = await seedPerson(db)
    await createCertificate(db, {
      personId: person.id,
      typeKey: 'medical',
      number: 'MED-1',
      issueDate: '2026-01-01',
      expiryDate: addDaysYmd(today, 400) ?? today,
    })
    await renderWithProviders(<DashboardRoute />, { db })
    expect(await screen.findByTestId('home-overdue-ok')).toHaveTextContent('OK')
    expect(screen.getByTestId('home-expiring-ok')).toHaveTextContent('OK')
    expect(screen.queryByTestId('home-overdue-none')).toBeNull()
  })

  it('hides a custom label while Me is locked and shows it again once Me is unlocked', async () => {
    const person = await seedPerson(db)
    await createCertificate(db, { personId: person.id, customType: 'Private clinic note', category: 'medical', expiryDate: addDaysYmd(today, 20) ?? today })
    await renderWithProviders(<DashboardRoute />, { db })
    const item = await screen.findByTestId('home-expiring-item')
    expect(item).toHaveTextContent('Private clinic note')
    act(() => lockStore.getState().lock('me'))
    await waitFor(() => expect(screen.getByTestId('home-expiring-item')).not.toHaveTextContent('Private clinic note'))
    act(() => lockStore.getState().unlock('me'))
    await waitFor(() => expect(screen.getByTestId('home-expiring-item')).toHaveTextContent('Private clinic note'))
  })
})
