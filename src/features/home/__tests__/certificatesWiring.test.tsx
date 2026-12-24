import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { createCertificate } from '@/data/repositories'
import { lockStore, resetLockStore } from '@/data/security'
import { addDaysYmd, todayYmd } from '@/domain/ymd'
import home from '@/i18n/locales/en/home.json'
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
    // No dot joiners anywhere (craft rule D2).
    expect(screen.getByTestId('home-attention').textContent).not.toContain('·')
    // The tiles carry the counts, in the status colours only while they count something.
    const overdue = screen.getByTestId('home-overdue-count')
    expect(overdue).toHaveAccessibleName('Overdue 1')
    expect(overdue).toHaveAttribute('data-tone', 'overdue')
    const soon = screen.getByTestId('home-expiring-count')
    expect(soon).toHaveAccessibleName('Due soon 1')
    expect(soon).toHaveAttribute('data-tone', 'due')
    expect(screen.getByTestId('home-jobs-count')).toHaveAttribute('data-tone', 'plain')
    // A tile leads to the list: its title takes the focus.
    fireEvent.click(overdue)
    expect(screen.getByRole('heading', { name: 'Needs action' })).toHaveFocus()
  })

  it('says nothing is tracked yet (not a green OK) while nothing is, and links to add a document only', async () => {
    await seedPerson(db)
    await renderWithProviders(<DashboardRoute />, { db })
    expect(await screen.findByTestId('home-attention-none')).toHaveTextContent(home.attention.noneBody)
    expect(screen.queryByTestId('home-attention-ok')).toBeNull()
    expect(screen.getByTestId('home-overdue-count')).toHaveAttribute('data-tone', 'plain')
    const links = screen.getAllByRole('link', { name: 'Add your first document' })
    expect(links).toHaveLength(1)
    expect(links[0]).toHaveAttribute('href', '/me/certificates/new')
    expect(screen.queryByRole('link', { name: /equipment/i })).toBeNull()
    expect(screen.queryByTestId('home-add-equipment')).toBeNull()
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
    expect(await screen.findByTestId('home-attention-ok')).toHaveAttribute('data-status', 'ok')
    expect(screen.queryByTestId('home-attention-none')).toBeNull()
    expect(screen.getByTestId('home-overdue-count')).toHaveTextContent('Overdue 0')
    expect(screen.getByTestId('home-overdue-count')).toHaveAttribute('data-tone', 'plain')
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
