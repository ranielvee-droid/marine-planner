/**
 * Test helpers shared by every module's tests.
 *
 *   const db = await makeTestDb()          // sql.js in memory, foreign keys on, latest schema
 *   const person = await seedPerson(db)
 *   const ship = await seedShip(db, { name: 'MV Example' })
 *   const assignment = await seedAssignment(db, { personId: person.id, shipId: ship.id })
 *
 * All seed data is synthetic. Call `db.close()` in `afterEach` to free memory.
 */
import { openTestDatabase } from '@/data/db/open'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import type { Executor } from '@/data/repositories/_shared'
import { type AssignmentInput, createAssignment } from '@/data/repositories/assignments'
import { type PersonInput, createPerson } from '@/data/repositories/persons'
import { type ShipInput, createShip } from '@/data/repositories/ships'
import type { Person, Ship, ShipAssignment } from '@/domain/types'
import { expect } from 'vitest'
import { createElement, type ReactElement } from 'react'
import { fireEvent, render, screen, waitFor, within, type RenderResult } from '@testing-library/react'
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router'
import { AppProviders } from '@/app/providers'
import { repos as appRepos } from '@/app/repos'
import type { Database } from '@/data/db/Database'
import { getAllSettings } from '@/data/repositories/settings'
import type { Settings } from '@/domain/settings'
import { initI18n } from '@/i18n'

/** A fixed "today" for status and planner tests. */
export const TEST_TODAY = '2026-12-12'

/** Fresh in-memory database with the latest schema and foreign keys enabled. */
export async function makeTestDb(): Promise<SqlJsDatabase> {
  return openTestDatabase()
}

export async function seedPerson(db: Executor, overrides: PersonInput = {}): Promise<Person> {
  return createPerson(db, { fullName: 'Test Officer', rank: 'Third Officer', ...overrides })
}

export async function seedShip(db: Executor, overrides: Partial<ShipInput> = {}): Promise<Ship> {
  return createShip(db, {
    name: 'MV Test Vessel',
    imo: '9074729',
    callSign: 'TEST1',
    flag: 'Test Flag',
    shipType: 'Bulk carrier',
    mmsi: '123456789',
    ...overrides,
  })
}

/**
 * Creates a current contract. Missing `personId` / `shipId` are seeded first.
 * Defaults: signed on 2026-10-01 for 6 months (planned sign-off derived: 2027-04-01).
 */
export async function seedAssignment(db: Executor, overrides: Partial<AssignmentInput> = {}): Promise<ShipAssignment> {
  const personId = overrides.personId ?? (await seedPerson(db)).id
  const shipId = overrides.shipId ?? (await seedShip(db)).id
  return createAssignment(db, {
    personId,
    shipId,
    rank: 'Third Officer',
    signOnDate: '2026-10-01',
    contractMonths: 6,
    isCurrent: true,
    ...overrides,
  })
}

// ---------------------------------------------------------------------------------------------
// renderWithProviders (added by the app shell)
// ---------------------------------------------------------------------------------------------


export interface RenderWithProvidersOptions {
  /** Database to use; default a fresh `makeTestDb()` (closed by the caller via the returned `db`). */
  db?: Database
  /** Settings handed to SettingsProvider; default `getAllSettings(db)`. */
  settings?: Settings
  /** Initial URL of the in-memory router. Default `/`. */
  route?: string
  /** Extra routes next to the one rendering `ui` (which matches every path not listed here). */
  routes?: RouteObject[]
  language?: string
}

export interface RenderWithProvidersResult extends RenderResult {
  db: Database
  router: ReturnType<typeof createMemoryRouter>
}

/**
 * Renders `ui` inside the app providers (i18next, DbProvider, SettingsProvider) and a memory
 * router, the same stack the app uses. Async because i18n and the test database initialise first.
 *
 *   const { db, getByRole } = await renderWithProviders(<MyScreen />, { route: '/ship' })
 *   afterEach(() => { cleanup() })   // Vitest has no globals: clean up explicitly
 */
export async function renderWithProviders(ui: ReactElement, options: RenderWithProvidersOptions = {}): Promise<RenderWithProvidersResult> {
  await initI18n(options.language ?? 'en')
  const db = options.db ?? (await makeTestDb())
  const settings = options.settings ?? (await getAllSettings(db))
  const router = createMemoryRouter([...(options.routes ?? []), { path: '*', element: ui }], { initialEntries: [options.route ?? '/'] })
  const result = render(createElement(AppProviders, { db, settings, repos: appRepos, children: createElement(RouterProvider, { router }) }))
  return { ...result, db, router }
}

/** Opens a kit DateField (by the test id of its container), types a date in the sheet's typed entry and sets it. */
export async function pickDate(testId: string, typed: string, { expectError = false }: { expectError?: boolean } = {}): Promise<void> {
  fireEvent.click(within(screen.getByTestId(testId)).getAllByRole('button')[0]!)
  const box = await screen.findByRole('textbox', { name: 'Or type a date' })
  fireEvent.change(box, { target: { value: typed } })
  fireEvent.click(screen.getByRole('button', { name: 'Set date' }))
  if (!expectError) await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Or type a date' })).toBeNull())
}
