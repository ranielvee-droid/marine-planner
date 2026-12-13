import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { createEmployer, createNextOfKin, listEmployers, listNextOfKin } from '@/data/repositories'
import { makeTestDb, seedPerson } from '@/test/utils'

import { renderMe } from './renderMe'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  cleanup()
  await db.close()
})

describe('Next of kin', () => {
  it('adds a contact field by field and shows a tel: link', async () => {
    const person = await seedPerson(db)
    await renderMe(db, '/me/next-of-kin')
    fireEvent.click(await screen.findByTestId('me-kin-add'))
    const name = await screen.findByTestId('me-kin-sheet-name')
    fireEvent.change(name, { target: { value: 'Sample Relative' } })
    fireEvent.blur(name)
    await waitFor(async () => expect(await listNextOfKin(db, person.id)).toHaveLength(1))
    const phone = screen.getByTestId('me-kin-sheet-phone')
    expect(phone).toHaveAttribute('inputmode', 'tel')
    fireEvent.change(phone, { target: { value: '+63 900 000 0001' } })
    fireEvent.blur(phone)
    await waitFor(async () => expect((await listNextOfKin(db, person.id))[0]?.phone).toBe('+63 900 000 0001'))
    fireEvent.click(screen.getByTestId('me-kin-sheet-done'))
    const card = await screen.findByTestId('me-kin-card')
    expect(within(card).getByTestId('me-kin-call')).toHaveAttribute('href', 'tel:+639000000001')
  })

  it('deletes only after confirming', async () => {
    const person = await seedPerson(db)
    await createNextOfKin(db, { personId: person.id, name: 'Sample Relative' })
    await renderMe(db, '/me/next-of-kin')
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Sample Relative' }))
    const dialog = await screen.findByRole('alertdialog')
    // "Cancel" plus the verb of the button that opened it; the entry point is the red danger-ghost.
    expect(screen.getByRole('button', { name: 'Delete Sample Relative' })).toHaveAttribute('data-variant', 'danger-ghost')
    expect(within(dialog).getByTestId('me-confirm-delete')).toHaveTextContent('Delete')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(await listNextOfKin(db, person.id)).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Delete Sample Relative' }))
    fireEvent.click(await screen.findByTestId('me-confirm-delete'))
    await waitFor(async () => expect(await listNextOfKin(db, person.id)).toHaveLength(0))
  })
})

describe('Employers', () => {
  it('shows the agency and the principal as two slots, and adds another agency as current', async () => {
    const person = await seedPerson(db)
    await createEmployer(db, { personId: person.id, kind: 'agency', name: 'Example Manning Agency Inc.', phone: '+63 2 0000 0000' })
    await renderMe(db, '/me/employers')
    const agency = await screen.findByTestId('me-employer-agency')
    const principal = screen.getByTestId('me-employer-principal')
    expect(within(agency).getByText('Example Manning Agency Inc.')).toBeInTheDocument()
    expect(within(principal).getByText('No principal or company yet.')).toBeInTheDocument()
    fireEvent.click(within(agency).getByTestId('me-employer-agency-add'))
    const name = await screen.findByTestId('me-employer-sheet-name')
    fireEvent.change(name, { target: { value: 'Second Sample Agency' } })
    fireEvent.blur(name)
    await waitFor(async () => expect((await listEmployers(db, person.id)).filter((e) => e.kind === 'agency')).toHaveLength(2))
    fireEvent.click(screen.getByTestId('me-employer-sheet-done'))
    await waitFor(() => expect(within(screen.getByTestId('me-employer-agency')).getByText('Earlier')).toBeInTheDocument())
  })
})
