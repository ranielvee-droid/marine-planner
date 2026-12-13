import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { isHapticsEnabled } from '@/data/platform/haptics'
import { addErrorLog, countErrorLog, getSetting } from '@/data/repositories'
import { useToastStore } from '@/design/components'
import { useThemeStore } from '@/design/theme'
import { changeLanguage, i18n } from '@/i18n'
import { makeTestDb, renderWithProviders } from '@/test/utils'

import SettingsScreen from '../SettingsScreen'
import { ErrorLogSection } from '../sections/ErrorLogSection'
import { AboutSection } from '../sections/AboutSection'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
  useToastStore.setState({ toasts: [] })
  useThemeStore.getState().setTheme('dark')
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
    for (const id of ['appearance', 'language', 'units', 'time', 'alerts', 'security', 'backup', 'ship', 'errors', 'about']) {
      expect(within(hub).getByTestId(`settings-row-${id}`)).toBeInTheDocument()
    }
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

describe('Appearance', () => {
  it('applies the theme at once and saves it, including Auto', async () => {
    await open('/settings/appearance')
    fireEvent.click(screen.getByRole('radio', { name: 'Night red' }))
    expect(document.documentElement.dataset.theme).toBe('night')
    await waitFor(async () => expect(await getSetting(db, 'theme')).toBe('night'))
    // In Night red only the Night preview is drawn.
    expect(screen.queryByTestId('swatch-day')).toBeNull()
    expect(screen.getByTestId('swatch-night')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'Auto' }))
    await waitFor(async () => expect(await getSetting(db, 'theme')).toBe('auto'))
    expect(await screen.findAllByText('Saved')).not.toHaveLength(0)
  })

  it('stores the vibration choice in settings and applies it', async () => {
    await open('/settings/appearance')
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
  it('saves display, a preset offset, a typed offset and the 12-hour clock', async () => {
    await open('/settings/time')
    fireEvent.click(screen.getByRole('radio', { name: 'Ship time' }))
    fireEvent.click(within(screen.getByTestId('zone-chips')).getByRole('radio', { name: '+08' }))
    await waitFor(async () => expect(await getSetting(db, 'time')).toMatchObject({ display: 'zone', zoneOffsetMinutes: 480 }))

    fireEvent.click(within(screen.getByTestId('zone-chips')).getByRole('radio', { name: 'Other' }))
    const custom = screen.getByTestId('zone-custom')
    fireEvent.change(custom, { target: { value: 'abc' } })
    expect(await screen.findByText(/between -14:00 and \+14:00/)).toBeInTheDocument()
    fireEvent.change(custom, { target: { value: '+5:45' } })
    await waitFor(async () => expect((await getSetting(db, 'time')).zoneOffsetMinutes).toBe(345))

    fireEvent.click(screen.getByRole('switch', { name: /24-hour clock/ }))
    await waitFor(async () => expect((await getSetting(db, 'time')).use24h).toBe(false))
  })

  it('starts "Other" empty, keeps the saved offset until a valid one is typed and refuses +05:17', async () => {
    const { setSetting } = await import('@/data/repositories')
    await setSetting(db, 'time', { display: 'zone', zoneOffsetMinutes: 480, use24h: true })
    await open('/settings/time')
    fireEvent.click(within(screen.getByTestId('zone-chips')).getByRole('radio', { name: 'Other' }))
    const custom = screen.getByTestId('zone-custom')
    expect(custom).toHaveValue('')
    fireEvent.change(custom, { target: { value: '+05:17' } })
    expect(await screen.findByText(/quarter hours/)).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 20))
    expect((await getSetting(db, 'time')).zoneOffsetMinutes).toBe(480)
    fireEvent.change(custom, { target: { value: '-9:30' } })
    await waitFor(async () => expect((await getSetting(db, 'time')).zoneOffsetMinutes).toBe(-570))
  })

  it('opens the typed field for a stored offset that is not a preset', async () => {
    const { setSetting } = await import('@/data/repositories')
    await setSetting(db, 'time', { display: 'zone', zoneOffsetMinutes: 345, use24h: true })
    await open('/settings/time')
    expect(screen.getByTestId('zone-custom')).toHaveValue('+05:45')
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
    expect(screen.getByText(/Phase 2/)).toBeInTheDocument()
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
