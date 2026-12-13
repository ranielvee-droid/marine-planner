import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { createNextOfKin, getFirstPerson, getPersonProfile, updateAssignment, upsertPersonProfile } from '@/data/repositories'
import { makeTestDb, seedAssignment, seedShip } from '@/test/utils'

import { renderMe } from './renderMe'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  cleanup()
  await db.close()
})

describe('Me hub', () => {
  it('shows the cards in the brief order with the sea-service total', async () => {
    const first = await seedAssignment(db, { signOnDate: '2025-01-01', contractMonths: 6 })
    await updateAssignment(db, first.id, { signOffDate: '2025-01-31', isCurrent: false })
    const ship = await seedShip(db, { name: 'MV Second Sample' })
    const second = await seedAssignment(db, { personId: first.personId, shipId: ship.id, signOnDate: '2025-03-01', contractMonths: 1 })
    await updateAssignment(db, second.id, { signOffDate: '2025-03-10', isCurrent: false })
    await upsertPersonProfile(db, first.personId, { nationality: 'Examplean' })
    await renderMe(db, '/me')
    expect(await screen.findByTestId('me-service-total')).toHaveTextContent('41')
    expect(screen.getByText('Examplean')).toBeInTheDocument()
    const order = ['me-profile', 'me-service', 'me-hub-contract', 'me-hub-kin', 'me-hub-employers', 'me-hub-bank', 'me-hub-sizes'].map((id) => screen.getByTestId(id))
    for (let i = 1; i < order.length; i += 1) {
      expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
  })

  it('makes every hub card one target named by its title, with no controls inside', async () => {
    const a = await seedAssignment(db)
    await createNextOfKin(db, { personId: a.personId, name: 'Sample Relative', relationship: 'Mother', phone: '+63 900 000 0001' })
    const { router } = await renderMe(db, '/me')
    const kin = await screen.findByTestId('me-hub-kin')
    expect(kin).toHaveAttribute('role', 'button')
    expect(kin).toHaveAccessibleName('Next of kin')
    expect(within(kin).getByText('Sample Relative')).toBeInTheDocument()
    expect(within(kin).getByTestId('me-hub-kin-phone')).toHaveTextContent('+63 900 000 0001')
    for (const id of ['me-profile', 'me-service', 'me-hub-contract', 'me-hub-kin', 'me-hub-employers', 'me-hub-bank', 'me-hub-sizes', 'me-exports']) {
      const card = screen.getByTestId(id)
      expect(card).toHaveAttribute('role', 'button')
      expect(card.querySelector('a, button, [role="button"]')).toBeNull()
    }
    fireEvent.click(screen.getByRole('button', { name: 'Profile' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/me/profile'))
    await router.navigate('/me')
    fireEvent.click(await screen.findByRole('button', { name: 'Next of kin' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/me/next-of-kin'))
  })

  it('marks the current contract with a neutral badge, not the OK status', async () => {
    await seedAssignment(db)
    await renderMe(db, '/me')
    const contract = await screen.findByTestId('me-hub-contract')
    expect(within(contract).getByTestId('current-badge')).toHaveTextContent('Current')
    expect(contract.querySelector('[data-status="ok"]')).toBeNull()
  })

  it('has no roadmap words', async () => {
    await seedAssignment(db)
    await renderMe(db, '/me')
    await screen.findByTestId('me-hub')
    expect(document.body.textContent).not.toMatch(/Phase \d|Later phase/i)
  })
})

describe('Profile', () => {
  it('autosaves the full name on person and a profile field, with no clear buttons', async () => {
    await seedAssignment(db)
    await renderMe(db, '/me/profile')
    const name = await screen.findByTestId('me-field-name')
    expect(screen.queryByRole('button', { name: /^clear/i })).toBeNull()
    fireEvent.change(name, { target: { value: 'Another Sample' } })
    fireEvent.blur(name)
    await waitFor(async () => expect((await getFirstPerson(db))?.fullName).toBe('Another Sample'))
    const person = await getFirstPerson(db)
    const height = screen.getByTestId('me-field-height')
    expect(height).toHaveAttribute('inputmode', 'decimal')
    fireEvent.change(height, { target: { value: '172,5' } })
    fireEvent.blur(height)
    await waitFor(async () => expect((await getPersonProfile(db, person!.id))?.heightCm).toBe(172.5))
  })

  it('validates the e-mail gently and never stores an invalid one', async () => {
    const a = await seedAssignment(db)
    await renderMe(db, '/me/profile')
    const email = await screen.findByTestId('me-field-email')
    expect(email).toHaveAttribute('inputmode', 'email')
    fireEvent.change(email, { target: { value: 'not-an-address' } })
    expect(screen.queryByText(/Enter an e-mail address/)).toBeNull()
    fireEvent.blur(email)
    expect(await screen.findByText(/Enter an e-mail address/)).toBeInTheDocument()
    expect((await getPersonProfile(db, a.personId))?.email ?? null).toBeNull()
    fireEvent.change(email, { target: { value: 'sample@example.com' } })
    fireEvent.blur(email)
    await waitFor(async () => expect((await getPersonProfile(db, a.personId))?.email).toBe('sample@example.com'))
  })

  it('saves sex and blood type from their choices', async () => {
    const a = await seedAssignment(db)
    await renderMe(db, '/me/profile')
    fireEvent.click(await screen.findByRole('radio', { name: /Prefer not to say/ }))
    await waitFor(async () => expect((await getPersonProfile(db, a.personId))?.sex).toBe('Not stated'))
    fireEvent.click(screen.getByRole('button', { name: /Blood type/ }))
    fireEvent.click(await screen.findByRole('radio', { name: 'AB−' }))
    await waitFor(async () => expect((await getPersonProfile(db, a.personId))?.bloodType).toBe('AB-'))
  })
})
