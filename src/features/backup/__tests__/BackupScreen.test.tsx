import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BackupError, type BackupService, type InspectResult, type Manifest, type SavedBackup } from '@/data/backup'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { addBackupLog, getSetting, patchSetting } from '@/data/repositories'
import { resetLockGuard } from '@/features/lock/guard'
import { pinMock, resetSecurityMocks } from '@/features/lock/__tests__/mocks'
import { useToastStore } from '@/design/components'
import { makeTestDb, renderWithProviders } from '@/test/utils'

import BackupScreen from '../BackupScreen'
import { BackupPreview } from '../BackupPreview'

vi.mock('@/data/security/pin', async (importOriginal) => {
  const { pinMock: mock } = await import('@/features/lock/__tests__/mocks')
  return { ...(await importOriginal<object>()), ...mock }
})

const NOW = '2026-12-12T12:00:00.000Z'

const manifest: Manifest = {
  format: 'seafarer-assistant-backup',
  formatVersion: 1,
  appVersion: '0.1.0',
  schemaVersion: 1,
  createdAt: '2026-12-10T08:15:00.000Z',
  kind: 'manual',
  device: { id: 'dev-1', name: 'Test tablet' },
  counts: { ship: 2, person: 1, ship_assignment: 3, app_setting: 9 },
  attachments: 0,
  dataSha256: 'a'.repeat(64),
}

function inspectResult(overrides: Partial<InspectResult> = {}): InspectResult {
  return {
    manifest,
    preview: {
      personName: 'Test Officer',
      ships: ['MV Test One', 'MV Test Two'],
      counts: manifest.counts,
      createdAt: manifest.createdAt,
      appVersion: manifest.appVersion,
      schemaVersion: manifest.schemaVersion,
      deviceName: 'Test tablet',
    },
    encrypted: false,
    integrity: { ok: true, problems: [], details: [] },
    ...overrides,
  }
}

const saved = (fileName: string, createdAt: string, sizeBytes = 2048): SavedBackup => ({ fileName, createdAt, sizeBytes })

function mockService(overrides: Partial<BackupService> = {}): BackupService {
  return {
    store: { kind: 'memory' } as BackupService['store'],
    backupNow: vi.fn(async () => ({ saved: saved('seafarer-assistant-backup-20261212-120000.seabak', NOW), manifest, encrypted: false, pruned: [] })),
    listBackups: vi.fn(async () => []),
    readBackup: vi.fn(async () => new Uint8Array()),
    inspect: vi.fn(async () => inspectResult()),
    restoreFrom: vi.fn(async () => manifest),
    deleteBackup: vi.fn(async () => undefined),
    importFromFile: vi.fn(async () => ({ fileName: 'old.seabak', bytes: new Uint8Array([80, 75]) })),
    share: vi.fn(async () => true),
    download: vi.fn(async () => true),
    runScheduler: vi.fn(),
    acknowledgeReminder: vi.fn(),
    ...overrides,
  } as BackupService
}

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
  useToastStore.setState({ toasts: [] })
  resetSecurityMocks()
  resetLockGuard()
})
afterEach(async () => {
  cleanup()
  await db.close()
})

async function show(service: BackupService, reloadApp = vi.fn()) {
  await renderWithProviders(<BackupScreen service={service} now={() => NOW} reloadApp={reloadApp} native={false} autosaveDelay={0} />, { db, route: '/backup' })
  await screen.findByTestId('backup-status')
  return reloadApp
}

describe('BackupScreen status and list', () => {
  it('shows "No backup yet" and the empty list when nothing is stored', async () => {
    await show(mockService())
    const status = screen.getByTestId('backup-status')
    expect(status).toHaveAttribute('data-freshness', 'none')
    expect(within(status).getByText('No backup yet')).toBeInTheDocument()
    expect(within(status).getByText('Browser storage on this device')).toBeInTheDocument()
    expect(await screen.findByTestId('backup-empty')).toBeInTheDocument()
  })

  it('offers Back up now as the next step of the empty state (tonal, so the status card keeps the one primary)', async () => {
    const service = mockService()
    await show(service)
    const cta = within(await screen.findByTestId('backup-empty')).getByTestId('backup-empty-now')
    expect(cta).toHaveTextContent('Back up now')
    expect(cta).toHaveAttribute('data-variant', 'tonal')
    expect(document.querySelectorAll('[data-variant="primary"]')).toHaveLength(1)
    fireEvent.click(cta)
    expect(await screen.findByTestId('backup-now-sheet')).toBeInTheDocument()
  })

  it('lists stored backups newest first with size and the encrypted mark from the log', async () => {
    const files = [saved('seafarer-assistant-backup-20261212-090000.seabak', '2026-12-12T09:00:00.000Z', 12_700), saved('seafarer-assistant-backup-20261201-090000.seabak', '2026-12-01T09:00:00.000Z')]
    await addBackupLog(db, { kind: 'manual', at: '2026-12-12T09:00:00.000Z', fileName: files[0]!.fileName, sizeBytes: 12_700, encrypted: true })
    await show(mockService({ listBackups: vi.fn(async () => files) }))
    const rows = await screen.findAllByTestId('backup-row')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]!).getByText('Encrypted')).toBeInTheDocument()
    expect(within(rows[0]!).getByText('12.4 kB')).toBeInTheDocument()
    expect(within(rows[1]!).queryByText('Encrypted')).toBeNull()
    // Size and the Encrypted tag are separate facts, never joined with a dot.
    expect(rows[0]!.querySelector('[data-fact-list]')).not.toBeNull()
    expect(rows[0]!.textContent).not.toContain('·')
    expect(screen.getByTestId('backup-status')).toHaveAttribute('data-freshness', 'ok')
  })

  it('deletes a backup only after the confirm dialog', async () => {
    const file = saved('seafarer-assistant-backup-20261212-090000.seabak', '2026-12-12T09:00:00.000Z')
    const service = mockService({ listBackups: vi.fn(async () => [file]) })
    await show(service)
    fireEvent.click(await screen.findByRole('button', { name: `Delete ${file.fileName}` }))
    expect(service.deleteBackup).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByTestId('backup-delete-confirm'))
    await waitFor(() => expect(service.deleteBackup).toHaveBeenCalledWith(file.fileName))
  })
})

describe('BackupScreen layout', () => {
  it('puts Back up now (the only filled button) and Restore in the status card footer', async () => {
    await show(mockService())
    const status = screen.getByTestId('backup-status')
    expect(within(status).getByTestId('backup-now')).toHaveAttribute('data-variant', 'primary')
    expect(within(status).getByTestId('backup-restore')).toHaveAttribute('data-variant', 'secondary')
    expect(document.querySelectorAll('[data-variant="primary"]')).toHaveLength(1)
    // "Backups to keep" names the count; no helper line repeats the chosen number.
    expect(screen.queryByText('7 backups')).toBeNull()
  })
})

describe('Back up now', () => {
  it('backs up with no password and confirms with a toast', async () => {
    const service = mockService()
    await show(service)
    fireEvent.click(screen.getByTestId('backup-now'))
    fireEvent.click(await screen.findByTestId('backup-now-submit'))
    await waitFor(() => expect(service.backupNow).toHaveBeenCalledWith({ password: undefined }))
    await waitFor(() => expect(useToastStore.getState().toasts.some((t) => t.kind === 'success')).toBe(true))
  })

  it('refuses mismatched passwords and passes a confirmed one', async () => {
    const service = mockService()
    await show(service)
    fireEvent.click(screen.getByTestId('backup-now'))
    fireEvent.change(await screen.findByTestId('backup-password'), { target: { value: 'Harbour-pilot-7' } })
    expect(screen.getByTestId('password-strength')).toHaveAttribute('data-strength', 'strong')
    fireEvent.change(screen.getByTestId('backup-password-confirm'), { target: { value: 'Harbour-pilot-8' } })
    fireEvent.click(screen.getByTestId('backup-now-submit'))
    expect(await screen.findByText(/passwords do not match/)).toBeInTheDocument()
    expect(service.backupNow).not.toHaveBeenCalled()
    fireEvent.change(screen.getByTestId('backup-password-confirm'), { target: { value: 'Harbour-pilot-7' } })
    fireEvent.click(screen.getByTestId('backup-now-submit'))
    await waitFor(() => expect(service.backupNow).toHaveBeenCalledWith({ password: 'Harbour-pilot-7' }))
  })

  it('shows the mapped error in the sheet when the backup fails', async () => {
    const service = mockService({ backupNow: vi.fn(async () => Promise.reject(new BackupError('storage', 'x', {}, new Error('Permission denied')))) })
    await show(service)
    fireEvent.click(screen.getByTestId('backup-now'))
    fireEvent.click(await screen.findByTestId('backup-now-submit'))
    expect(await screen.findByText(/not allowed to use this storage/)).toBeInTheDocument()
  })
})

describe('Restore from file', () => {
  it('previews, warns, restores after confirm and offers Reload app', async () => {
    const service = mockService()
    const reloadApp = await show(service)
    fireEvent.click(screen.getByTestId('backup-restore'))
    expect(await screen.findByTestId('backup-preview')).toBeInTheDocument()
    expect(screen.getByTestId('restore-replace-warning')).toHaveTextContent('safety backup')
    expect(service.restoreFrom).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('restore-confirm'))
    await waitFor(() => expect(service.restoreFrom).toHaveBeenCalledWith(expect.any(Uint8Array), { password: undefined, fileName: 'old.seabak' }))
    fireEvent.click(await screen.findByTestId('restore-reload'))
    expect(reloadApp).toHaveBeenCalledTimes(1)
  })

  it('covers the app after a restore and re-boots once even when left without the button', async () => {
    const service = mockService()
    const reloadApp = await show(service)
    fireEvent.click(screen.getByTestId('backup-restore'))
    fireEvent.click(await screen.findByTestId('restore-confirm'))
    const done = await screen.findByTestId('restore-done')
    expect(done).toHaveAttribute('role', 'dialog')
    expect(done).toHaveAttribute('aria-modal', 'true')
    expect(done.className).toContain('fixed')
    expect(reloadApp).not.toHaveBeenCalled()
    // Android Back / any route change unmounts the screen: stale state must not survive.
    cleanup()
    expect(reloadApp).toHaveBeenCalledTimes(1)
  })

  it('does not reload twice when Reload app is tapped and the screen then unmounts', async () => {
    const service = mockService()
    const reloadApp = await show(service)
    fireEvent.click(screen.getByTestId('backup-restore'))
    fireEvent.click(await screen.findByTestId('restore-confirm'))
    fireEvent.click(await screen.findByTestId('restore-reload'))
    cleanup()
    expect(reloadApp).toHaveBeenCalledTimes(1)
  })

  it('asks for the password of an encrypted file and reports a wrong one', async () => {
    const inspect = vi.fn(async (_bytes: Uint8Array, password?: string) => {
      if (password === undefined) throw new BackupError('password-required', 'x')
      if (password !== 'right-password') throw new BackupError('wrong-password', 'x')
      return inspectResult({ encrypted: true })
    })
    const service = mockService({ inspect })
    await show(service)
    fireEvent.click(screen.getByTestId('backup-restore'))
    const field = await screen.findByTestId('restore-password-input')
    fireEvent.change(field, { target: { value: 'wrong' } })
    fireEvent.click(screen.getByTestId('restore-unlock'))
    expect(await screen.findByText(/Wrong password/)).toBeInTheDocument()
    fireEvent.change(screen.getByTestId('restore-password-input'), { target: { value: 'right-password' } })
    fireEvent.click(screen.getByTestId('restore-unlock'))
    expect(await screen.findByText('Password protected')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('restore-confirm'))
    await waitFor(() => expect(service.restoreFrom).toHaveBeenCalledWith(expect.any(Uint8Array), { password: 'right-password', fileName: 'old.seabak' }))
  })

  it('does nothing when the file picker is cancelled', async () => {
    const service = mockService({ importFromFile: vi.fn(async () => null) })
    await show(service)
    fireEvent.click(screen.getByTestId('backup-restore'))
    await waitFor(() => expect(service.importFromFile).toHaveBeenCalled())
    expect(service.inspect).not.toHaveBeenCalled()
    expect(screen.queryByTestId('restore-sheet')).toBeNull()
  })

  it('explains a newer-schema file and never restores it', async () => {
    const service = mockService({ inspect: vi.fn(async () => Promise.reject(new BackupError('newer-schema', 'x'))) })
    await show(service)
    fireEvent.click(screen.getByTestId('backup-restore'))
    expect(await screen.findByTestId('restore-failed')).toHaveTextContent('newer version of the app')
    expect(service.restoreFrom).not.toHaveBeenCalled()
  })
})

describe('BackupPreview', () => {
  it('renders integrity, versions, person, ships and counts from a manifest', async () => {
    await renderWithProviders(<BackupPreview result={inspectResult()} fileName="x.seabak" time={{ display: 'utc', zoneOffsetMinutes: 0, use24h: true }} language="en" />, { db })
    expect(screen.getByTestId('integrity-ok')).toHaveTextContent('complete and unchanged')
    expect(screen.getByText('10 Dec 2026, 08:15 UTC')).toBeInTheDocument()
    expect(screen.getByText('Test Officer')).toBeInTheDocument()
    expect(screen.getByText('MV Test One, MV Test Two')).toBeInTheDocument()
    const rows = within(screen.getByTestId('backup-counts')).getAllByRole('row')
    // Header + person, ships, contracts, settings in the fixed order.
    expect(rows.map((r) => r.textContent)).toEqual(['TableRows', 'Person1', 'Ships2', 'Contracts3', 'Settings9'])
  })

  it('lists integrity problems and offers no restore', async () => {
    const result = inspectResult({ integrity: { ok: false, problems: ['checksum-mismatch'], details: [] } })
    await renderWithProviders(<BackupPreview result={result} fileName="x.seabak" time={{ display: 'utc', zoneOffsetMinutes: 0, use24h: true }} language="en" />, { db })
    expect(screen.getByTestId('integrity-bad')).toBeInTheDocument()
    expect(screen.getByText(/does not match its checksum/)).toBeInTheDocument()
  })
})

describe('Automatic backup settings', () => {
  it('writes auto daily, keep and reminder without touching lastAutoAt', async () => {
    const { patchSetting } = await import('@/data/repositories')
    await patchSetting(db, 'backup', { lastAutoAt: '2026-12-11T00:00:00.000Z' })
    await show(mockService())
    const card = screen.getByTestId('backup-settings')
    fireEvent.click(within(card).getByRole('switch'))
    fireEvent.click(within(card).getByRole('radio', { name: '14' }))
    fireEvent.click(within(card).getByRole('radio', { name: 'Off' }))
    await waitFor(async () => {
      const backup = await getSetting(db, 'backup')
      expect(backup).toMatchObject({ autoDaily: false, keep: 14, reminderDays: 0, lastAutoAt: '2026-12-11T00:00:00.000Z' })
    })
  })
})

describe('BackupScreen: PIN before backup, share and restore when a lock is on', () => {
  function typePin(root: HTMLElement, pin: string): void {
    for (const digit of pin) fireEvent.click(within(root).getByRole('button', { name: digit }))
    fireEvent.click(within(root).getByTestId('pin-submit'))
  }

  it('asks for the PIN before Back up now, Download and Restore with the Me lock on', async () => {
    await patchSetting(db, 'security', { meLock: true })
    const service = mockService({ listBackups: vi.fn(async () => [saved('seafarer-assistant-backup-20261211-080000.seabak', '2026-12-11T08:00:00.000Z')]) })
    await show(service)
    await waitFor(() => expect(pinMock.hasPin).toHaveBeenCalled())

    fireEvent.click(screen.getByTestId('backup-now'))
    let sheet = await screen.findByRole('dialog', { name: 'Enter your PIN to back up' })
    expect(screen.queryByTestId('backup-now-sheet')).toBeNull()
    typePin(sheet, '1111')
    expect(await within(sheet).findByTestId('pin-wrong')).toBeInTheDocument()
    typePin(sheet, '2580')
    const nowSheet = await screen.findByRole('dialog', { name: 'Back up now' })
    expect(within(nowSheet).getByTestId('backup-now-sheet')).toBeInTheDocument()
    fireEvent.click(within(nowSheet).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    fireEvent.click(await screen.findByRole('button', { name: /^Download / }))
    sheet = await screen.findByRole('dialog', { name: 'Enter your PIN to share this backup' })
    expect(service.download).not.toHaveBeenCalled()
    typePin(sheet, '2580')
    await waitFor(() => expect(service.download).toHaveBeenCalledTimes(1))

    fireEvent.click(screen.getByTestId('backup-restore'))
    sheet = await screen.findByRole('dialog', { name: 'Enter your PIN to restore' })
    expect(service.importFromFile).not.toHaveBeenCalled()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(service.importFromFile).not.toHaveBeenCalled()
  })

  it('needs no PIN when no lock is on', async () => {
    const service = mockService()
    await show(service)
    fireEvent.click(screen.getByTestId('backup-restore'))
    await waitFor(() => expect(service.importFromFile).toHaveBeenCalled())
    expect(screen.queryByRole('dialog', { name: 'Enter your PIN to restore' })).toBeNull()
  })

  it('says plainly that automatic backups are not encrypted, as neutral advice (not the amber due notice)', async () => {
    await show(mockService())
    expect(screen.getByTestId('backup-auto-plain')).toHaveTextContent('Automatic backups are not encrypted')
    expect(screen.getByTestId('backup-auto-plain')).toHaveAttribute('data-notice', 'caution')
  })
})

describe('RestoreSheet: replace warning and destructive action', () => {
  it('keeps Cancel and the destructive verb at opposite ends of the action row', async () => {
    await show(mockService())
    fireEvent.click(screen.getByTestId('backup-restore'))
    const confirm = await screen.findByTestId('restore-confirm')
    const sheet = screen.getByRole('dialog', { name: 'Restore from file' })
    const cancel = within(sheet).getByRole('button', { name: 'Cancel' })
    expect(cancel.className).toContain('mr-auto')
    expect(cancel.compareDocumentPosition(confirm) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('names the file check in words at once and adds the progress bar only after a second', async () => {
    let finish: (value: InspectResult) => void = () => undefined
    const service = mockService({ inspect: vi.fn(() => new Promise<InspectResult>((resolve) => (finish = resolve))) })
    await show(service)
    fireEvent.click(screen.getByTestId('backup-restore'))
    const checking = await screen.findByTestId('restore-checking')
    expect(checking).toHaveTextContent('Checking file')
    expect(within(checking).queryByRole('progressbar')).toBeNull()
    expect(await within(checking).findByRole('progressbar', {}, { timeout: 2000 })).toBeInTheDocument()
    finish(inspectResult())
    expect(await screen.findByTestId('restore-confirm')).toBeInTheDocument()
  })

  it('puts the warning right under the file check and labels the action "Replace my data"', async () => {
    await show(mockService())
    fireEvent.click(screen.getByTestId('backup-restore'))
    const confirm = await screen.findByTestId('restore-confirm')
    expect(confirm).toHaveTextContent('Replace my data')
    expect(confirm).toHaveAttribute('data-variant', 'danger')
    const placard = screen.getByTestId('integrity-ok')
    const warning = screen.getByTestId('restore-replace-warning')
    expect(placard.parentElement?.nextElementSibling).toBe(warning)
    expect(warning).toHaveTextContent('A safety backup of the current data is written first')
  })
})
