/** Adversarial review: date entry from number pads, adding a ship while a contract is open, i18n parity. */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { getAssignment, listShips } from '@/data/repositories'
import { useToastStore } from '@/design/components'
import { makeTestDb, renderWithProviders, seedAssignment } from '@/test/utils'

import enHome from '@/i18n/locales/en/home.json'
import enMe from '@/i18n/locales/en/me.json'
import enShip from '@/i18n/locales/en/ship.json'
import filHome from '@/i18n/locales/fil/home.json'
import filMe from '@/i18n/locales/fil/me.json'
import filShip from '@/i18n/locales/fil/ship.json'

import ShipScreen from '../ShipScreen'
import { normalizeDateText, readDate, readDateNotBefore } from '../shipForm'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
  useToastStore.setState({ toasts: [] })
})
afterEach(async () => {
  cleanup()
  await db.close()
})

describe('date entry without a hyphen key', () => {
  it('reads digits-only and separated forms as YYYY-MM-DD', () => {
    expect(readDate('20261101')).toEqual({ ok: true, value: '2026-11-01' })
    expect(readDate('2026 11 1')).toEqual({ ok: true, value: '2026-11-01' })
    expect(readDate('2026.11.01')).toEqual({ ok: true, value: '2026-11-01' })
    expect(readDate('2026/1/9')).toEqual({ ok: true, value: '2026-01-09' })
    expect(readDate('20261301')).toEqual({ ok: false, error: 'date' })
    expect(readDate('2026110')).toEqual({ ok: false, error: 'date' })
    expect(readDate('01-11-2026')).toEqual({ ok: false, error: 'date' })
    expect(normalizeDateText('  ')).toBe('')
    expect(readDateNotBefore('2026-10-01', 'signOffBeforeSignOn')('20260930')).toEqual({ ok: false, error: 'signOffBeforeSignOn' })
  })

  it('saves a sign-on typed as digits and shows it as YYYY-MM-DD after blur', async () => {
    const contract = await seedAssignment(db)
    await renderWithProviders(<ShipScreen autosaveDelay={0} />, { db, route: '/ship' })
    const signOn = await screen.findByTestId('ship-field-signOn')
    fireEvent.change(signOn, { target: { value: '20261015' } })
    fireEvent.blur(signOn)
    await waitFor(async () => expect((await getAssignment(db, contract.id))?.signOnDate).toBe('2026-10-15'))
    expect(signOn).toHaveValue('2026-10-15')
    expect(signOn).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('accepts a digits-only sign-off date in the dialog', async () => {
    const contract = await seedAssignment(db)
    await renderWithProviders(<ShipScreen autosaveDelay={0} />, { db, route: '/ship' })
    fireEvent.click(await screen.findByTestId('ship-sign-off'))
    fireEvent.change(await screen.findByTestId('ship-sign-off-date'), { target: { value: '20270315' } })
    expect(screen.getByText('Reads as 15 Mar 2027')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('ship-sign-off-confirm'))
    await waitFor(async () => expect((await getAssignment(db, contract.id))?.signOffDate).toBe('2027-03-15'))
  })
})

describe('adding a ship while a contract is open', () => {
  it('defaults to "ship only" and keeps the open contract current', async () => {
    const contract = await seedAssignment(db)
    await renderWithProviders(<ShipScreen autosaveDelay={0} />, { db, route: '/ship' })
    fireEvent.click(await screen.findByTestId('ship-add'))
    const toggle = await screen.findByRole('switch', { name: /current contract/ })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(screen.queryByTestId('ship-add-signon')).toBeNull()
    fireEvent.change(screen.getByTestId('ship-add-name'), { target: { value: 'MV Earlier Example' } })
    fireEvent.click(screen.getByTestId('ship-add-submit'))
    await waitFor(async () => expect(await listShips(db)).toHaveLength(2))
    const after = await getAssignment(db, contract.id)
    expect(after?.isCurrent).toBe(true)
    expect(after?.signOffDate).toBeNull()
  })

  it('warns before a new current contract would end the open one', async () => {
    await seedAssignment(db)
    await renderWithProviders(<ShipScreen autosaveDelay={0} />, { db, route: '/ship' })
    fireEvent.click(await screen.findByTestId('ship-add'))
    fireEvent.click(await screen.findByRole('switch', { name: /current contract/ }))
    expect(await screen.findByTestId('ship-add-open-warning')).toHaveTextContent(/still open/)
    expect(screen.getByTestId('ship-add-signon')).toBeInTheDocument()
  })
})

type Json = { [key: string]: string | Json }
function keys(obj: Json, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) => (typeof v === 'string' ? [`${prefix}${k}`] : keys(v, `${prefix}${k}.`)))
}
function lookup(obj: Json, path: string): string | Json | undefined {
  return path.split('.').reduce<string | Json | undefined>((o, k) => (o && typeof o === 'object' ? o[k] : undefined), obj)
}

describe('i18n (home / ship / me)', () => {
  const pairs: [string, Json, Json][] = [
    ['home', enHome as Json, filHome as Json],
    ['ship', enShip as Json, filShip as Json],
    ['me', enMe as Json, filMe as Json],
  ]
  it.each(pairs)('fil/%s.json only has keys that exist in English, and none is empty', (_ns, en, fil) => {
    const enKeys = new Set(keys(en))
    for (const key of keys(fil)) {
      expect(enKeys.has(key), key).toBe(true)
      expect(String(lookup(fil, key)).trim(), key).not.toBe('')
    }
    for (const key of enKeys) expect(String(lookup(en, key)).trim(), key).not.toBe('')
  })
})
