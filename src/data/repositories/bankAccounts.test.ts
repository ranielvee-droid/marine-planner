import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { bankAccountFormSchema } from '@/domain/schemas'
import { maskSensitive } from '@/lib/format'
import { makeTestDb, seedPerson } from '@/test/utils'
import { createBankAccount, deleteBankAccount, getBankAccount, listBankAccounts, updateBankAccount } from './bankAccounts'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

describe('bankAccountsRepo', () => {
  it('stores the full number (masking is display-only) and keeps one primary account', async () => {
    const person = await seedPerson(db)
    const main = await createBankAccount(db, { personId: person.id, bankName: 'Example Bank', accountNumber: '000123456789', swift: 'EXMPPHM1' })
    const second = await createBankAccount(db, { personId: person.id, bankName: 'Sample Savings', accountNumber: '000987654321' })
    expect(main).toMatchObject({ isPrimary: true, accountNumber: '000123456789' })
    expect(second.isPrimary).toBe(false)
    expect((await getBankAccount(db, main.id))?.accountNumber).toBe('000123456789')
    expect(maskSensitive(main.accountNumber ?? '')).toMatch(/6789$/)
    await updateBankAccount(db, second.id, { isPrimary: true })
    expect((await listBankAccounts(db, person.id)).map((a) => [a.bankName, a.isPrimary])).toEqual([
      ['Sample Savings', true],
      ['Example Bank', false],
    ])
  })

  it('validates input; the form checks SWIFT/BIC and account number characters', async () => {
    const person = await seedPerson(db)
    await expect(createBankAccount(db, { personId: person.id, accountNumber: '1'.repeat(65) })).rejects.toBeInstanceOf(ValidationError)
    await expect(updateBankAccount(db, 'missing', { bankName: 'X' })).rejects.toBeInstanceOf(NotFoundError)
    expect(bankAccountFormSchema.safeParse({ bankName: 'Example Bank', swift: 'EXMPPHM1XXX', accountNumber: '0001 2345-6789' }).success).toBe(true)
    expect(bankAccountFormSchema.safeParse({ bankName: 'Example Bank', swift: 'EXMP' }).success).toBe(false)
    expect(bankAccountFormSchema.safeParse({ bankName: 'Example Bank', accountNumber: '=HYPERLINK()' }).success).toBe(false)
    expect(bankAccountFormSchema.safeParse({ bankName: '' }).success).toBe(false)
  })

  it('deletes', async () => {
    const person = await seedPerson(db)
    const a = await createBankAccount(db, { personId: person.id, bankName: 'X' })
    expect(await deleteBankAccount(db, a.id)).toBe(true)
    expect(await listBankAccounts(db, person.id)).toEqual([])
  })
})
