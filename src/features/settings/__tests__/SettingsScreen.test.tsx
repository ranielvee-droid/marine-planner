import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { isHapticsEnabled } from '@/data/platform/haptics'
import { addErrorLog, countErrorLog, getSetting } from '@/data/repositories'
import { useToastStore } from '@/design/components'
import { changeLanguage, i18n } from '@/i18n'
import { makeTestDb, renderWithProviders } from '@/test/utils'

import SettingsScreen from '../SettingsScreen'
import { ErrorLogSection } from '../sections/ErrorLogSection'
import { AboutSection } from '../sections/AboutSection'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
  useToastStore.setState({ toasts: [] })
})
afterEach(async () => {
  cleanup()
  await changeLanguage('en')
  await db.close()
})

async function open(route: string) {
  return renderWithProviders(<SettingsScreen />, { db, route })
}

describe('Settings hub', () => {
  it('lists every section with its current value and opens one', async () => {
    const { router } = await open('/settings')
    const hub = screen.getByTestId('settings-hub')
    for (const id of ['language', 'units', 'time', 'vibration', 'alerts', 'security', 'backup', 'ship', 'errors', 'about']) {
      expect(within(hub).getByTestId(`settings-row-${id}`)).toBeInTheDocument()
    }
    // One light look: there is no theme to choose (owner decision 24 Dec 2026).
    expect(within(hub).queryByText(/theme|appearance|night/i)).toBeNull()
    expect(within(hub).getByTestId('settings-row-time')).toHaveTextContent('Times shown in UTC')
    fireEvent.click(within(hub).getByText('Units'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/units'))
    // Phone: the section replaced the hub; go back to it.
    await act(async () => {
      await router.navigate('/settings')
    })
    fireEvent.click(within(screen.getByTestId('settings-hub')).getByText('Backup and restore'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/backup'))
  })
})

describe('Settings layout (craft rules)', () => {
  it('joins the units summary with commas, never a dot joiner', async () => {
    await open('/settings')
    const units = screen.getByTestId('settings-row-units')
    expect(units).toHaveTextContent('nm, m, kn, °C, hPa')
    expect(units.textContent).not.toContain('·')
  })

  it('puts each settings block in one white container', async () => {
    await open('/settings/vibration')
    const block = screen.getByTestId('vibration-group')
    expect(within(block).getByRole('switch', { name: /Vibration feedback/ }).closest('[data-surface="raised"]')).not.toBeNull()
  })

  it('shows the time preview as separate facts, never joined with a dot', async () => {
    await renderWithProviders(<SettingsScreen section="time" />, { db, route: '/settings/time' })
    const preview = screen.getByTestId('time-preview')
    expect(preview.querySelector('[data-fact-list]')).not.toBeNull()
    expect(preview.textContent).not.toContain('·')
  })
})

describe('Vibration', () => {
  it('stores the vibration choice in settings and applies it', async () => {
    await open('/settings/vibration')
    fireEvent.click(screen.getByRole('switch', { name: /Vibration feedback/ }))
    await waitFor(async () => expect(await getSetting(db, 'haptics')).toBe(false))
    expect(isHapticsEnabled()).toBe(false)
    fireEvent.click(screen.getByRole('switch', { name: /Vibration feedback/ }))
    await waitFor(async () => expect(await getSetting(db, 'haptics')).toBe(true))
    expect(isHapticsEnabled()).toBe(true)
  })
})

describe('Language', () => {
  it('switches live to Filipino and saves it', async () => {
    await open('/settings/language')
    fireEvent.click(screen.getByText('Filipino'))
    await waitFor(async () => expect(await getSetting(db, 'language')).toBe('fil'))
    await waitFor(() => expect(i18n.language).toBe('fil'))
  })
})

describe('Units', () => {
  it('saves each quantity into settings.units', async () => {
    await open('/settings/units')
    fireEvent.click(screen.getByRole('radio', { name: 'ft' }))
    fireEvent.click(screen.getByRole('radio', { name: '°F' }))
    fireEvent.click(screen.getByRole('radio', { name: 'inHg' }))
    await waitFor(async () => expect(await getSetting(db, 'units')).toEqual({ distance: 'nm', depth: 'ft', speed: 'kn', temperature: 'F', pressure: 'inHg' }))
  })
})

describe('Time', () => {
  it('saves display, an offset from the list, ±1 h steps and the 12-hour clock', async () => {
    await open('/settings/time')
    fireEvent.click(screen.getByRole('radio', { name: 'Ship time' }))
    const zone = screen.getByTestId('zone-offset')
    fireEvent.click(within(zone).getByRole('button', { name: /Ship time zone/ }))
    fireEvent.click(await screen.findByRole('radio', { name: 'UTC+05:45' }))
    await waitFor(async () => expect(await getSetting(db, 'time')).toMatchObject({ display: 'zone', zoneOffsetMinutes: 345 }))

    fireEvent.click(screen.getByTestId('zone-advance'))
    await waitFor(async () => expect((await getSetting(db, 'time')).zoneOffsetMinutes).toBe(405))
    fireEvent.click(screen.getByTestId('zone-retard'))
    fireEvent.click(screen.getByTestId('zone-retard'))
    await waitFor(async () => expect((await getSetting(db, 'time')).zoneOffsetMinutes).toBe(285))

    fireEvent.click(screen.getByRole('switch', { name: /24-hour clock/ }))
    await waitFor(async () => expect((await getSetting(db, 'time')).use24h).toBe(false))
  })

  it('keeps the ±1 h steps inside −12:00…+14:00', async () => {
    const { setSetting } = await import('@/data/repositories')
    await setSetting(db, 'time', { display: 'zone', zoneOffsetMinutes: 840, use24h: true })
    await open('/settings/time')
    expect(screen.getByTestId('zone-advance')).toBeDisabled()
    expect(screen.getByTestId('zone-retard')).toBeEnabled()
  })

  it('shows a stored offset that is not on the list', async () => {
    const { setSetting } = await import('@/data/repositories')
    await setSetting(db, 'time', { display: 'zone', zoneOffsetMinutes: 15, use24h: true })
    await open('/settings/time')
    expect(within(screen.getByTestId('zone-offset')).getByText('UTC+00:15')).toBeInTheDocument()
  })
})

describe('Alerts', () => {
  it('toggles the due windows and the on-the-day alert', async () => {
    await open('/settings/alerts')
    const months = screen.getByTestId('alert-months')
    const three = within(months).getByRole('button', { name: /3 months before/ })
    expect(three).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(three)
    await waitFor(async () => expect((await getSetting(db, 'alerts')).monthsBefore).toEqual([6, 1]))
    fireEvent.click(screen.getByRole('switch', { name: /Alert on the expiry day/ }))
    await waitFor(async () => expect((await getSetting(db, 'alerts')).onDay).toBe(false))
    expect(screen.getByText(/arrive in an app update/)).toBeInTheDocument()
  })

  it('has no ship group: only personal document alerts are set here', async () => {
    await open('/settings/alerts')
    expect(screen.queryByTestId('settings-ship-alerts')).toBeNull()
    expect(screen.queryByText(/equipment|survey window|ship certificate/i)).toBeNull()
  })

  it('links the ship profile row to the Ship tab', async () => {
    const { router } = await open('/settings')
    fireEvent.click(within(screen.getByTestId('settings-hub')).getByText('Ship profile'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/ship'))
  })
})

describe('Error log', () => {
  it('shows a designed empty state', async () => {
    await renderWithProviders(<ErrorLogSection />, { db })
    expect(await screen.findByTestId('errors-empty')).toHaveTextContent('No errors recorded')
  })

  it('expands a stack, copies all entries and clears after confirmation', async () => {
    await addErrorLog(db, { level: 'error', source: 'test', message: 'First failure', stack: 'Error: First failure\n  at line 1' })
    await addErrorLog(db, { level: 'warn', message: 'Second warning' })
    const copy = vi.fn(async (_text: string) => true)
    await renderWithProviders(<ErrorLogSection copy={copy} />, { db })
    const rows = await screen.findAllByTestId('error-row')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]!).getByText('Warning')).toBeInTheDocument()
    fireEvent.click(within(rows[1]!).getByRole('button', { expanded: false }))
    expect(within(rows[1]!).getByText(/at line 1/)).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('errors-copy'))
    await waitFor(() => expect(copy).toHaveBeenCalledTimes(1))
    const text = copy.mock.calls[0]![0]
    expect(text).toContain('First failure')
    expect(text).toContain('Second warning')
    await waitFor(() => expect(useToastStore.getState().toasts.some((t) => t.message === 'Error log copied')).toBe(true))

    // Clear is a flat red text action, apart from Copy (craft rules C5), with a verb and an object.
    expect(screen.getByTestId('errors-clear')).toHaveAttribute('data-variant', 'danger-ghost')
    expect(screen.getByTestId('errors-clear')).toHaveTextContent('Clear log')
    fireEvent.click(screen.getByTestId('errors-clear'))
    expect(await countErrorLog(db)).toBe(2)
    fireEvent.click(await screen.findByTestId('errors-clear-confirm'))
    expect(await screen.findByTestId('errors-empty')).toBeInTheDocument()
    expect(await countErrorLog(db)).toBe(0)
  })

  it('says so when copying fails', async () => {
    await addErrorLog(db, { level: 'info', message: 'Note' })
    await renderWithProviders(<ErrorLogSection copy={async () => false} />, { db })
    fireEvent.click(await screen.findByTestId('errors-copy'))
    await waitFor(() => expect(useToastStore.getState().toasts.some((t) => t.kind === 'error')).toBe(true))
  })
})

describe('About', () => {
  it('shows version, the privacy note, licences and the dev gallery link when allowed', async () => {
    const getVersion = async () => ({ version: '9.8.7', build: '42', name: 'x', id: 'web' })
    await renderWithProviders(<AboutSection getVersion={getVersion} showGallery />, { db })
    expect(await screen.findByText('9.8.7')).toBeInTheDocument()
    expect(screen.getByTestId('about-privacy')).toHaveTextContent('Your data stays on this device')
    // The offline fact moved here from the app bar.
    expect(screen.getByTestId('about-offline')).toHaveTextContent('Works fully offline. Nothing leaves this device.')
    const licences = screen.getByTestId('about-licences')
    expect(within(licences).getByText('sql.js')).toBeInTheDocument()
    expect(within(licences).getByText('ISC')).toBeInTheDocument()
    expect(screen.getByTestId('about-gallery')).toBeInTheDocument()
    // The platform is a translated word, not the raw id.
    expect(screen.getByTestId('about-version')).toHaveTextContent('Web browser')
    expect(screen.getByTestId('about-version')).not.toHaveTextContent(/\bweb\b/)
    cleanup()
    await renderWithProviders(<AboutSection getVersion={getVersion} showGallery={false} />, { db })
    await screen.findByText('9.8.7')
    expect(screen.queryByTestId('about-gallery')).toBeNull()
  })
})

describe('Security slot', () => {
  it('renders the lock module section inside Settings', async () => {
    await act(async () => {
      await open('/settings/security')
    })
    expect(await screen.findByTestId('security-settings', {}, { timeout: 3000 })).toBeInTheDocument()
  })
})
