import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { createCertificate } from '@/data/repositories'
import { addDaysYmd, todayYmd } from '@/domain/ymd'
import { makeTestDb, renderWithProviders, seedPerson } from '@/test/utils'

import DashboardRoute from '../DashboardRoute'

let db: SqlJsDatabase
beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  cleanup()
  await db.close()
})

describe('Home with the certificate register wired in', () => {
  it('shows expired and expiring documents by type label, each linking to its detail', async () => {
    const person = await seedPerson(db)
    const today = todayYmd(new Date(), 'utc')
    const aff = await createCertificate(db, { personId: person.id, typeKey: 'aff', number: 'AFF-1', issueDate: '2020-01-01', expiryDate: addDaysYmd(today, -12) ?? today })
    const medical = await createCertificate(db, { personId: person.id, typeKey: 'medical', number: 'MED-1', issueDate: '2026-01-01', expiryDate: addDaysYmd(today, 20) ?? today })
    await renderWithProviders(<DashboardRoute />, { db })
    const overdue = await screen.findByTestId('home-overdue-item')
    expect(overdue).toHaveTextContent('Advanced fire fighting (AFF)')
    expect(within(overdue).getByRole('link')).toHaveAttribute('href', `/me/certificates/${aff.id}`)
    const expiring = await screen.findByTestId('home-expiring-item')
    expect(expiring).toHaveTextContent('Medical certificate (PEME)')
    expect(within(expiring).getByRole('link')).toHaveAttribute('href', `/me/certificates/${medical.id}`)
  })
})
