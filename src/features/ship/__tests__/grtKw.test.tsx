import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { getShip } from '@/data/repositories'
import { makeTestDb, renderWithProviders, seedAssignment } from '@/test/utils'

import ShipScreen from '../ShipScreen'
import { readMeasure } from '../shipForm'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  cleanup()
  await db.close()
})

describe('GRT and kW', () => {
  it('reads measures', () => {
    expect(readMeasure('32 000')).toEqual({ ok: true, value: 32000 })
    expect(readMeasure('9480,5')).toEqual({ ok: true, value: 9480.5 })
    expect(readMeasure('')).toEqual({ ok: true, value: null })
    expect(readMeasure('lots')).toEqual({ ok: false, error: 'measure' })
    expect(readMeasure('2000000')).toEqual({ ok: false, error: 'measure' })
  })

  it('autosaves GRT and kW on the ship particulars, and links the contract to the tracker', async () => {
    const a = await seedAssignment(db)
    const { router } = await renderWithProviders(<ShipScreen autosaveDelay={0} />, { db, route: '/ship' })
    const grt = await screen.findByTestId('ship-field-grt')
    fireEvent.change(grt, { target: { value: '32000' } })
    fireEvent.blur(grt)
    const kw = screen.getByTestId('ship-field-kw')
    fireEvent.change(kw, { target: { value: '9000' } })
    fireEvent.blur(kw)
    await waitFor(async () => expect(await getShip(db, a.shipId)).toMatchObject({ grt: 32000, kw: 9000 }))
    // Under the ship's name: separate facts (no dot joiners), grouped thousands, figures in mono, units in the UI face.
    await waitFor(() => expect(Array.from(screen.getByTestId('ship-facts').querySelectorAll('li')).map((li) => li.textContent?.replace(/\s+/g, ' '))).toEqual(['Bulk carrier', '32,000 GRT', '9,000 kW']))
    expect(screen.getByTestId('ship-facts').textContent).not.toContain('·')
    expect(Array.from(screen.getByTestId('ship-facts').querySelectorAll('.numerals')).map((n) => n.textContent)).toEqual(['32,000', '9,000'])
    fireEvent.click(screen.getByTestId('ship-open-tracker'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/me/contract'))
  })

  it('takes GRT and kW in the add-ship sheet', async () => {
    await seedAssignment(db)
    await renderWithProviders(<ShipScreen autosaveDelay={0} />, { db, route: '/ship' })
    fireEvent.click(await screen.findByTestId('ship-add'))
    fireEvent.change(await screen.findByTestId('ship-add-name'), { target: { value: 'MV Added Sample' } })
    fireEvent.change(screen.getByTestId('ship-add-grt'), { target: { value: 'big' } })
    fireEvent.click(screen.getByTestId('ship-add-submit'))
    expect(await screen.findByText(/Enter a number from 0 to 1000000/)).toBeInTheDocument()
    fireEvent.change(screen.getByTestId('ship-add-grt'), { target: { value: '41000' } })
    fireEvent.change(screen.getByTestId('ship-add-kw'), { target: { value: '21000' } })
    fireEvent.click(screen.getByRole('switch', { name: /Start my current contract/ }))
    fireEvent.click(screen.getByTestId('ship-add-submit'))
    await waitFor(async () => {
      const rows = await db.query<{ grt: number; kw: number }>("SELECT grt, kw FROM ship WHERE name = 'MV Added Sample'")
      expect(rows[0]).toEqual({ grt: 41000, kw: 21000 })
    })
  })
})
