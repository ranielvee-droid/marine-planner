import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { seedDemo } from '@/app/seed'
import { MemoryAttachmentStore } from '@/data/attachments/store'
import type { SavedExport } from '@/data/platform/files'
import { initI18n } from '@/i18n'
import { makeTestDb, renderWithProviders } from '@/test/utils'

import { ExportOptionsDialog } from '../ExportOptionsDialog'
import ExportsScreen from '../ExportsScreen'
import { DEFAULT_OPTIONS } from '../model'

beforeAll(async () => {
  await initI18n('en')
})
afterEach(() => {
  cleanup()
})

function switchNamed(name: RegExp): HTMLElement {
  return screen.getByRole('switch', { name })
}

/** The facts of a FactList, one string per item. */
function facts(testId: string): (string | null)[] {
  return within(screen.getByTestId(testId))
    .getAllByRole('listitem')
    .map((item) => item.textContent)
}

describe('ExportOptionsDialog', () => {
  it('starts with every CV option off and creates with what was turned on', () => {
    const onCreate = vi.fn()
    render(<ExportOptionsDialog kind="cv" open initial={DEFAULT_OPTIONS.cv} onCancel={() => undefined} onCreate={onCreate} />)
    expect(screen.getByRole('dialog', { name: 'CV options' })).toBeInTheDocument()
    for (const name of [/Hide document numbers/, /Include my photo/, /Include next of kin/]) expect(switchNamed(name)).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByText('Bank and allotment details are never included in any export.')).toBeInTheDocument()
    fireEvent.click(switchNamed(/Hide document numbers/))
    fireEvent.click(switchNamed(/Include next of kin/))
    fireEvent.click(screen.getByRole('button', { name: 'Create PDF' }))
    expect(onCreate).toHaveBeenCalledWith({ maskNumbers: true, includePhoto: false, includeNextOfKin: true })
  })

  it('register: picks a filter and allows renewal history only with "All documents"', () => {
    const onCreate = vi.fn()
    render(<ExportOptionsDialog kind="registerCsv" open initial={DEFAULT_OPTIONS.registerCsv} onCancel={() => undefined} onCreate={onCreate} />)
    expect(screen.getByRole('radio', { name: /All documents/ })).toHaveAttribute('aria-checked', 'true')
    const history = switchNamed(/Include renewal history/)
    fireEvent.click(history)
    expect(history).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: /Expiring and expired/ }))
    expect(switchNamed(/Include renewal history/)).toHaveAttribute('aria-disabled', 'true')
    expect(switchNamed(/Include renewal history/)).toHaveAttribute('aria-checked', 'false')
    expect(screen.queryByRole('switch', { name: /photo/i })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Create CSV' }))
    expect(onCreate).toHaveBeenCalledWith({ maskNumbers: false, filter: 'attention', includeSuperseded: true })
  })

  it('cancel closes without creating', () => {
    const onCreate = vi.fn()
    const onCancel = vi.fn()
    render(<ExportOptionsDialog kind="registerPdf" open initial={DEFAULT_OPTIONS.registerPdf} onCancel={onCancel} onCreate={onCreate} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalled()
    expect(onCreate).not.toHaveBeenCalled()
  })
})

describe('ExportsScreen', () => {
  const NOW = new Date('2026-12-13T08:00:00.000Z')

  async function setup(route = '/me/exports') {
    const db = await makeTestDb()
    const store = new MemoryAttachmentStore()
    await seedDemo(db, () => NOW.toISOString(), { attachmentStore: store })
    const save = vi.fn(async (fileName: string): Promise<SavedExport> => ({ fileName, downloaded: true }))
    const view = await renderWithProviders(<ExportsScreen native={false} save={save} store={store} now={() => NOW} />, { db, route })
    return { ...view, save }
  }

  it('shows one card per export with its contents, options and a create button', async () => {
    const { db } = await setup()
    expect(await screen.findByTestId('export-card-cv')).toHaveTextContent("Seafarer's CV")
    expect(screen.getByTestId('export-card-cv')).toHaveTextContent('Bank and allotment details are never included.')
    // Separate facts (a list), never joined with " · " (craft rule D2).
    expect(facts('export-summary-cv')).toEqual(['Numbers: in full', 'No photo', 'No next of kin'])
    expect(facts('export-summary-registerPdf')).toEqual(['All documents', 'Numbers: in full'])
    expect(facts('export-format-cv')).toEqual(['PDF', 'One A4 page'])
    expect(screen.getByTestId('exports-screen')).not.toHaveTextContent('·')
    expect(screen.getByTestId('export-create-registerCsv')).toHaveTextContent('Create CSV')
    await db.close()
  })

  it('opens the options from the URL, creates the CSV and shows where it went', async () => {
    const { db, save, router } = await setup('/me/exports?options=registerCsv')
    expect(await screen.findByRole('dialog', { name: 'Register CSV options' })).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('export-options-create'))
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(await screen.findByTestId('export-result-registerCsv', {}, { timeout: 5000 })).toHaveTextContent('Downloaded')
    expect(screen.getByTestId('export-file-name-registerCsv')).toHaveTextContent('Certificate-register_2026-12-13.csv')
    expect(save).toHaveBeenCalledTimes(1)
    const [name, bytes, mime] = save.mock.calls[0] as unknown as [string, Uint8Array, string]
    expect(name).toBe('Certificate-register_2026-12-13.csv')
    expect(mime).toContain('text/csv')
    expect(new TextDecoder().decode(bytes)).toContain('P0000000A')
    // Web: "Download again" saves the same bytes once more.
    fireEvent.click(screen.getByTestId('export-share-registerCsv'))
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2))
    await db.close()
  })

  it('creates the CV with masked numbers and reports pages and size', async () => {
    const { db, save } = await setup()
    fireEvent.click(await screen.findByTestId('export-create-cv'))
    fireEvent.click(await screen.findByRole('switch', { name: /Hide document numbers/ }))
    fireEvent.click(screen.getByTestId('export-options-create'))
    const result = await screen.findByTestId('export-result-cv', {}, { timeout: 10000 })
    expect(result).toHaveTextContent('CV_2026-12-13.pdf')
    expect(facts('export-meta-cv')).toEqual([expect.stringMatching(/^1 page$/), expect.stringMatching(/^\d+(\.\d+)?\s?KB$/)])
    expect(screen.getByTestId('export-summary-cv')).toHaveTextContent('Numbers: last 4 characters')
    const [, bytes] = save.mock.calls[0] as unknown as [string, Uint8Array]
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-')
    await db.close()
  })
})
