/**
 * `bank_account` repository: bank / allotment details. Values are stored as entered; masking to
 * the last 4 digits is display-only (`maskSensitive` in `@/lib/format`). Included in backups.
 */
import { NotFoundError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { type BankAccountInput, type BankAccountPatch, bankAccountInputSchema, bankAccountPatchSchema } from '@/domain/schemas'
import type { BankAccount, BankAccountRow } from '@/domain/types'
import { type Executor, asText, asTextOrNull, boolToInt, buildUpdate, intToBool, validateWith, withTransaction } from './_shared'

export type { BankAccountInput, BankAccountPatch } from '@/domain/schemas'

const SELECT = 'SELECT id, person_id, bank_name, account_name, account_number, branch, swift, allotment_notes, is_primary, created_at, updated_at FROM bank_account'

export function rowToBankAccount(row: BankAccountRow): BankAccount {
  return {
    id: row.id,
    personId: row.person_id,
    bankName: asText(row.bank_name),
    accountName: asTextOrNull(row.account_name),
    accountNumber: asTextOrNull(row.account_number),
    branch: asTextOrNull(row.branch),
    swift: asTextOrNull(row.swift),
    allotmentNotes: asTextOrNull(row.allotment_notes),
    isPrimary: intToBool(row.is_primary),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function bankAccountToRow(b: BankAccount): BankAccountRow {
  return {
    id: b.id,
    person_id: b.personId,
    bank_name: b.bankName,
    account_name: b.accountName,
    account_number: b.accountNumber,
    branch: b.branch,
    swift: b.swift,
    allotment_notes: b.allotmentNotes,
    is_primary: boolToInt(b.isPrimary),
    created_at: b.createdAt,
    updated_at: b.updatedAt,
  }
}

export async function listBankAccounts(db: Executor, personId: string): Promise<BankAccount[]> {
  const rows = await db.query<BankAccountRow>(`${SELECT} WHERE person_id = ? ORDER BY is_primary DESC, created_at ASC, rowid ASC`, [personId])
  return rows.map(rowToBankAccount)
}

export async function getBankAccount(db: Executor, id: string): Promise<BankAccount | null> {
  const rows = await db.query<BankAccountRow>(`${SELECT} WHERE id = ?`, [id])
  const row = rows[0]
  return row ? rowToBankAccount(row) : null
}

export async function requireBankAccount(db: Executor, id: string): Promise<BankAccount> {
  const account = await getBankAccount(db, id)
  if (!account) throw new NotFoundError('bank_account', id)
  return account
}

async function clearPrimary(tx: Executor, personId: string, exceptId: string, now: string): Promise<void> {
  await tx.run('UPDATE bank_account SET is_primary = 0, updated_at = ? WHERE person_id = ? AND is_primary = 1 AND id <> ?', [now, personId, exceptId])
}

/** Adds an account. The person's first account becomes primary unless `isPrimary: false` is given. */
export async function createBankAccount(db: Executor, input: BankAccountInput): Promise<BankAccount> {
  const data = validateWith(bankAccountInputSchema, input, 'bank account')
  return withTransaction(db, async (tx) => {
    const now = nowIso()
    const existing = await tx.query<{ n: number }>('SELECT COUNT(*) AS n FROM bank_account WHERE person_id = ?', [data.personId])
    const account: BankAccount = {
      id: newId(),
      personId: data.personId,
      bankName: data.bankName ?? '',
      accountName: data.accountName ?? null,
      accountNumber: data.accountNumber ?? null,
      branch: data.branch ?? null,
      swift: data.swift ?? null,
      allotmentNotes: data.allotmentNotes ?? null,
      isPrimary: data.isPrimary ?? Number(existing[0]?.n ?? 0) === 0,
      createdAt: now,
      updatedAt: now,
    }
    await tx.run(
      'INSERT INTO bank_account (id, person_id, bank_name, account_name, account_number, branch, swift, allotment_notes, is_primary, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        account.id,
        account.personId,
        account.bankName,
        account.accountName,
        account.accountNumber,
        account.branch,
        account.swift,
        account.allotmentNotes,
        boolToInt(account.isPrimary),
        now,
        now,
      ],
    )
    if (account.isPrimary) await clearPrimary(tx, account.personId, account.id, now)
    return account
  })
}

export async function updateBankAccount(db: Executor, id: string, patch: BankAccountPatch): Promise<BankAccount> {
  const data = validateWith(bankAccountPatchSchema, patch, 'bank account')
  return withTransaction(db, async (tx) => {
    const current = await requireBankAccount(tx, id)
    const now = nowIso()
    if (data.isPrimary === true) await clearPrimary(tx, current.personId, id, now)
    const update = buildUpdate({
      table: 'bank_account',
      set: {
        bank_name: data.bankName,
        account_name: data.accountName,
        account_number: data.accountNumber,
        branch: data.branch,
        swift: data.swift,
        allotment_notes: data.allotmentNotes,
        is_primary: data.isPrimary === undefined ? undefined : boolToInt(data.isPrimary),
        updated_at: now,
      },
      whereValue: id,
    })
    if (update) await tx.run(update.sql, update.params)
    return requireBankAccount(tx, id)
  })
}

export async function deleteBankAccount(db: Executor, id: string): Promise<boolean> {
  const result = await db.run('DELETE FROM bank_account WHERE id = ?', [id])
  return result.changes > 0
}

export const bankAccountsRepo = {
  list: listBankAccounts,
  get: getBankAccount,
  require: requireBankAccount,
  create: createBankAccount,
  update: updateBankAccount,
  delete: deleteBankAccount,
}
