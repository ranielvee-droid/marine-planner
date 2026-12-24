import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { loadDraft, saveDraft } from '@/data/autosave/drafts'
import type { Database } from '@/data/db/Database'
import { getAllSettings, listPersons, listShips } from '@/data/repositories'
import { changeLanguage, i18n } from '@/i18n'
import { renderWithProviders, seedPerson } from '@/test/utils'

import { DRAFT_KEY, defaultDraft, type OnboardingDraft } from '../model'
import OnboardingScreen from '../OnboardingScreen'

// The security step reads the PIN store and biometrics; neither exists in jsdom.
vi.mock('@/data/security', async (orig) => ({
  ...(await orig<object>()),
  hasPin: vi.fn(async () => false),
  getBiometricAvailability: vi.fn(async () => ({ available: false, code: 'unsupported-platform' })),
}))

const routes = [
  { path: '/onboarding', Component: OnboardingScreen },
  { path: '/onboarding/:step', Component: OnboardingScreen },
  { path: '/', element: <p>home screen</p> },
]

let opened: Database | null = null

async function open(route = '/onboarding', db?: Database) {
  const result = await renderWithProviders(<p>elsewhere</p>, { route, routes, db })
  opened = result.db
  return result
}

afterEach(async () => {
  cleanup()
  await opened?.close()
  opened = null
  await changeLanguage('en')
})

function draftAt(step: OnboardingDraft['step'], furthest: number, patch: Partial<OnboardingDraft> = {}): OnboardingDraft {
  return { ...defaultDraft(), step, furthest, ...patch }
}

describe('OnboardingScreen', () => {
  it('opens on the welcome step and moves on with Get started', async () => {
    const { router } = await open()
    expect(await screen.findByRole('heading', { level: 2, name: 'Welcome to Seafarer Assistant' })).toBeInTheDocument()
    // Phone: the welcome is one blue page; the step dots start with the first question.
    expect(screen.queryByRole('list', { name: 'Setup steps' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Get started/ }))
    expect(await screen.findByRole('heading', { level: 2, name: 'About you' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Setup steps' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/onboarding/profile')
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Welcome to Seafarer Assistant' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/onboarding')
  })

  it('switches the app language live and stores it', async () => {
    const { db } = await open()
    fireEvent.click(await screen.findByRole('button', { name: /Get started/ }))
    fireEvent.click(await screen.findByRole('radio', { name: 'Filipino' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Tungkol sa iyo' })).toBeInTheDocument()
    expect(i18n.language).toBe('fil')
    await waitFor(async () => expect((await getAllSettings(db)).language).toBe('fil'))
  })

  it('resumes at the saved step from the draft, with the earlier steps behind it', async () => {
    const { makeTestDb } = await import('@/test/utils')
    const db = await makeTestDb()
    await saveDraft(db, DRAFT_KEY, draftAt('ship', 2, { profile: { fullName: 'Test Officer', rank: '', language: 'en' } }))
    const { router } = await open('/onboarding', db)
    expect(await screen.findByRole('heading', { level: 2, name: 'Current ship' })).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.pathname).toBe('/onboarding/ship'))
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'About you' })).toBeInTheDocument()
    expect(screen.getByLabelText('Full name')).toHaveValue('Test Officer')
  })

  it('keeps the user on the ship step with a specific message until the name is given', async () => {
    const { makeTestDb } = await import('@/test/utils')
    const db = await makeTestDb()
    await saveDraft(db, DRAFT_KEY, draftAt('ship', 2))
    const { router } = await open('/onboarding/ship', db)
    await screen.findByRole('heading', { level: 2, name: 'Current ship' })
    fireEvent.click(screen.getByTestId('onboarding-next'))
    expect(await screen.findByText("Enter the ship's name. You can correct it later.")).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/onboarding/ship')
    fireEvent.change(screen.getByLabelText(/Ship name/), { target: { value: 'MV Test' } })
    expect(screen.queryByText("Enter the ship's name. You can correct it later.")).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('IMO number'), { target: { value: '9074728' } })
    expect(screen.getByText(/fail the IMO check digit/)).toBeInTheDocument()
  })

  it('autosaves typed fields into the draft', async () => {
    const { db } = await open('/onboarding')
    fireEvent.click(await screen.findByRole('button', { name: /Get started/ }))
    fireEvent.change(await screen.findByLabelText('Full name'), { target: { value: 'Test Officer' } })
    await waitFor(async () => expect((await loadDraft<OnboardingDraft>(db, DRAFT_KEY))?.profile.fullName).toBe('Test Officer'), { timeout: 2000 })
    expect((await loadDraft<OnboardingDraft>(db, DRAFT_KEY))?.step).toBe('profile')
  })

  it('finishes from the last step: rows created, draft cleared, Home opened', async () => {
    const { makeTestDb } = await import('@/test/utils')
    const db = await makeTestDb()
    await saveDraft(db, DRAFT_KEY, draftAt('backup', 7, { ship: { ...defaultDraft().ship, name: 'MV Test' }, profile: { fullName: 'Test Officer', rank: 'Third Officer', language: 'en' } }))
    const { router } = await open('/onboarding', db)
    await screen.findByRole('heading', { level: 2, name: 'Backup' })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Finish/ }))
    })
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(await listPersons(db)).toHaveLength(1)
    expect((await listShips(db))[0]?.name).toBe('MV Test')
    expect(await loadDraft(db, DRAFT_KEY)).toBeNull()
    expect((await getAllSettings(db)).onboarding.completedAt).toBeTruthy()
  })

  it('saves the new step at once on Next (no autosave delay), so a relaunch resumes there', async () => {
    const { db } = await open('/onboarding')
    fireEvent.click(await screen.findByRole('button', { name: /Get started/ }))
    await screen.findByRole('heading', { level: 2, name: 'About you' })
    // Well inside the 400 ms debounce: only the step-change flush can have written this.
    await waitFor(async () => expect((await loadDraft<OnboardingDraft>(db, DRAFT_KEY))?.furthest).toBe(1), { timeout: 250, interval: 20 })
    expect((await loadDraft<OnboardingDraft>(db, DRAFT_KEY))?.step).toBe('profile')
  })

  it('finishes only once when Finish is submitted twice in a row', async () => {
    const { makeTestDb } = await import('@/test/utils')
    const db = await makeTestDb()
    await saveDraft(db, DRAFT_KEY, draftAt('backup', 7, { ship: { ...defaultDraft().ship, name: 'MV Test' } }))
    const { router } = await open('/onboarding', db)
    await screen.findByRole('heading', { level: 2, name: 'Backup' })
    const form = screen.getByTestId('onboarding-step-backup')
    await act(async () => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(await listPersons(db)).toHaveLength(1)
    expect(await listShips(db)).toHaveLength(1)
  })

  it('goes Home without writing when a profile appeared while the flow was open', async () => {
    const { makeTestDb } = await import('@/test/utils')
    const db = await makeTestDb()
    await saveDraft(db, DRAFT_KEY, draftAt('backup', 7, { ship: { ...defaultDraft().ship, name: 'MV Test' } }))
    const { router } = await open('/onboarding', db)
    await screen.findByRole('heading', { level: 2, name: 'Backup' })
    await seedPerson(db)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Finish/ }))
    })
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(await listPersons(db)).toHaveLength(1)
    expect(await listShips(db)).toHaveLength(0)
  })

  it('shows a designed "already set up" state when a profile exists', async () => {
    const { makeTestDb } = await import('@/test/utils')
    const db = await makeTestDb()
    await seedPerson(db)
    await open('/onboarding', db)
    expect(await screen.findByTestId('onboarding-done')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Go to Home' })).toBeInTheDocument()
  })
})

describe('OnboardingScreen polish', () => {
  it('shows no "Saved" in the header until an answer is typed (a step change alone is not an answer)', async () => {
    const { db } = await open('/onboarding')
    fireEvent.click(await screen.findByRole('button', { name: /Get started/ }))
    await screen.findByRole('heading', { level: 2, name: 'About you' })
    // The step change is written at once; still nothing to report to the officer.
    await waitFor(async () => expect((await loadDraft<OnboardingDraft>(db, DRAFT_KEY))?.step).toBe('profile'))
    expect(screen.queryByText('Saved')).toBeNull()
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Test Officer' } })
    expect(await screen.findByText('Saved', {}, { timeout: 2000 })).toBeInTheDocument()
  })

  it('security without a PIN: the footer offers Skip for now and Set a PIN, the step has no button of its own', async () => {
    const { makeTestDb } = await import('@/test/utils')
    const db = await makeTestDb()
    await saveDraft(db, DRAFT_KEY, draftAt('security', 6))
    await open('/onboarding', db)
    await screen.findByRole('heading', { level: 2, name: 'Security' })
    const setPin = await screen.findByTestId('onboarding-set-pin')
    expect(setPin).toHaveTextContent('Set a PIN')
    expect(screen.getByTestId('onboarding-next')).toHaveTextContent('Skip for now')
    expect(screen.getAllByRole('button', { name: /Set a PIN/ })).toHaveLength(1)
    await waitFor(() => expect(setPin).toBeEnabled())
    fireEvent.click(setPin)
    expect(await screen.findByTestId('set-pin-flow')).toBeInTheDocument()
  })

  it('the contract step offers Today as a quick chip and shows "months" only beside a figure', async () => {
    const { makeTestDb } = await import('@/test/utils')
    const db = await makeTestDb()
    await saveDraft(db, DRAFT_KEY, draftAt('contract', 3))
    await open('/onboarding', db)
    await screen.findByRole('heading', { level: 2, name: 'Contract' })
    const months = screen.getByLabelText('Contract length')
    expect(months.parentElement).not.toHaveTextContent('months')
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(screen.getByRole('button', { name: 'Today' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.change(months, { target: { value: '6' } })
    expect(months.parentElement).toHaveTextContent('months')
  })

  it('tablet: "Your answers so far" stands beside the form, and Back and Next stay on the form column', async () => {
    const spy = vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: /min-width/.test(query),
          media: query,
          onchange: null,
          addListener: () => {},
          removeListener: () => {},
          addEventListener: () => {},
          removeEventListener: () => {},
          dispatchEvent: () => false,
        }) as MediaQueryList,
    )
    try {
      const { makeTestDb } = await import('@/test/utils')
      const db = await makeTestDb()
      await saveDraft(db, DRAFT_KEY, draftAt('ship', 2))
      await open('/onboarding', db)
      await screen.findByRole('heading', { level: 2, name: 'Current ship' })
      // Before any answer the panel says what will appear there, instead of seven "Not set" rows.
      const summary = screen.getByTestId('onboarding-summary')
      expect(summary).toHaveTextContent('Your answers so far')
      expect(summary).toHaveTextContent('Your answers show here as you fill in each step.')
      expect(summary).toHaveAttribute('data-surface', 'flat')
      fireEvent.change(screen.getByRole('textbox', { name: /^Ship name/ }), { target: { value: 'MV Example' } })
      expect(summary).toHaveTextContent('MV Example')
      // The footer row is the form column's width, with the summary's width kept free beside it.
      const next = screen.getByTestId('onboarding-next')
      expect(next.parentElement).toHaveClass('max-w-2xl')
      // No arrows on the way forward or back (craft rule D1).
      expect(next.querySelector('svg')).toBeNull()
      expect(screen.getByRole('button', { name: 'Back' }).querySelector('svg')).toBeNull()
    } finally {
      spy.mockRestore()
    }
  })

  it('the contract step shows the planned sign-off as a Readout, its label under the ledger', async () => {
    const { makeTestDb } = await import('@/test/utils')
    const db = await makeTestDb()
    await saveDraft(db, DRAFT_KEY, draftAt('contract', 3, { contract: { ...defaultDraft().contract, signOnDate: '2026-12-01', months: '6' } }))
    await open('/onboarding', db)
    const readout = await screen.findByTestId('planned-sign-off')
    expect(readout).toHaveAttribute('data-readout')
    expect(readout).toHaveTextContent('1 Jun 2027')
    expect(readout).toHaveAccessibleName('Planned sign-off')
  })
})
