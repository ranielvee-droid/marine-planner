import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { createBankAccount, listBankAccounts } from '@/data/repositories'
import { makeTestDb, seedPerson } from '@/test/utils'

import { renderMe } from './renderMe'

const NUMBER = '000123456789'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  cleanup()
  await db.close()
})

/** Text and every attribute value of the whole document (the sheet is portalled to body). */
function pageText(): string {
  const attrs = Array.from(document.querySelectorAll('*')).flatMap((el) => Array.from(el.attributes).map((a) => a.value))
  const values = Array.from(document.querySelectorAll('input')).map((i) => i.value)
  return [document.body.textContent ?? '', ...attrs, ...values].join('\n')
}

describe('Bank and allotment', () => {
  it('never puts the account number in the page while masked, on the screen and on the hub', async () => {
    const person = await seedPerson(db)
    await createBankAccount(db, { personId: person.id, bankName: 'Example Bank', accountNumber: NUMBER })
    await renderMe(db, '/me/bank')
    const card = await screen.findByTestId('me-bank-card')
    expect(within(card).getByText('•••• 6789')).toBeInTheDocument()
    expect(pageText()).not.toContain(NUMBER)
    expect(screen.getByText(/stored on this device and included in your backups/)).toBeInTheDocument()
    cleanup()
    await renderMe(db, '/me')
    await screen.findByTestId('me-hub-bank')
    expect(pageText()).not.toContain(NUMBER)
  })

  it('reveals with the eye and masks again', async () => {
    const person = await seedPerson(db)
    await createBankAccount(db, { personId: person.id, bankName: 'Example Bank', accountNumber: NUMBER })
    await renderMe(db, '/me/bank')
    const number = await screen.findByTestId('me-bank-number')
    fireEvent.click(within(number).getByRole('button', { name: /Show account number/ }))
    expect(within(number).getByText(NUMBER)).toBeInTheDocument()
    fireEvent.click(within(number).getByRole('button', { name: /Hide account number/ }))
    expect(pageText()).not.toContain(NUMBER)
  })

  it('shows the full number only in the edit sheet, with the storage warning, and masks it after Done', async () => {
    const person = await seedPerson(db)
    await createBankAccount(db, { personId: person.id, bankName: 'Example Bank', accountNumber: NUMBER })
    await renderMe(db, '/me/bank')
    fireEvent.click(await screen.findByTestId('me-bank-edit'))
    const sheet = await screen.findByTestId('me-bank-sheet')
    expect(within(sheet).getByTestId('me-bank-warning')).toHaveTextContent(/stored on this device and included in your backups/)
    const field = within(sheet).getByTestId('me-bank-sheet-accountNumber')
    expect(field).toHaveValue(NUMBER)
    fireEvent.change(field, { target: { value: '000123459999' } })
    fireEvent.blur(field)
    await waitFor(async () => expect((await listBankAccounts(db, person.id))[0]?.accountNumber).toBe('000123459999'))
    fireEvent.click(screen.getByTestId('me-bank-sheet-done'))
    await waitFor(() => expect(screen.queryByTestId('me-bank-sheet')).toBeNull())
    await waitFor(() => expect(pageText()).not.toContain('000123459999'))
    expect(screen.getByText('•••• 9999')).toBeInTheDocument()
  })

  it('adds an account field by field (created on the first save)', async () => {
    const person = await seedPerson(db)
    await renderMe(db, '/me/bank')
    fireEvent.click(await screen.findByTestId('me-bank-add'))
    const name = await screen.findByTestId('me-bank-sheet-bankName')
    fireEvent.change(name, { target: { value: 'Sample Savings Bank' } })
    fireEvent.blur(name)
    await waitFor(async () => expect(await listBankAccounts(db, person.id)).toHaveLength(1))
    const swift = screen.getByTestId('me-bank-sheet-swift')
    fireEvent.change(swift, { target: { value: 'exmpphm1' } })
    fireEvent.blur(swift)
    await waitFor(async () => expect((await listBankAccounts(db, person.id))[0]?.swift).toBe('EXMPPHM1'))
    expect(await listBankAccounts(db, person.id)).toHaveLength(1)
  })

  it('Enter on the last field saves and closes the sheet; Delete sits apart from Edit and Done', async () => {
    const person = await seedPerson(db)
    await createBankAccount(db, { personId: person.id, bankName: 'Example Bank', accountNumber: NUMBER })
    await renderMe(db, '/me/bank')
    const card = await screen.findByTestId('me-bank-card')
    expect(within(card).getByRole('button', { name: 'Delete Example Bank' })).toHaveTextContent('Delete account')
    expect(within(card).getByTestId('me-bank-edit')).toHaveTextContent('Edit account')
    fireEvent.click(within(card).getByTestId('me-bank-edit'))
    const sheet = await screen.findByTestId('me-bank-sheet')
    expect(sheet).toBeInTheDocument()
    const last = screen.getByTestId('me-bank-sheet-allotmentNotes')
    fireEvent.change(last, { target: { value: 'Sample allotment, monthly' } })
    fireEvent.keyDown(last, { key: 'Enter' })
    await waitFor(() => expect(screen.queryByTestId('me-bank-sheet')).toBeNull())
    await waitFor(async () => expect((await listBankAccounts(db, person.id))[0]?.allotmentNotes).toBe('Sample allotment, monthly'))
  })

  it('a new user sees what the screen is for and a button to add the first account', async () => {
    await seedPerson(db)
    await renderMe(db, '/me/bank')
    fireEvent.click(await screen.findByRole('button', { name: 'Add your first account' }))
    expect(await screen.findByTestId('me-bank-sheet')).toBeInTheDocument()
  })
})
