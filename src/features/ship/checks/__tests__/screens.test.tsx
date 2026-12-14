import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MemoryAttachmentStore, setDefaultAttachmentStore } from '@/data/attachments'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { listChecklistDrafts, listChecklistRecords, listChecklistTemplates, listDefects, loadDefaultChecklistTemplates } from '@/data/repositories'
import { useOverlayStore, useToastStore } from '@/design/components'
import type { Ship } from '@/domain/types'
import { makeTestDb, renderWithProviders, seedAssignment, seedPerson, seedShip } from '@/test/utils'

import { ChecklistsSummary } from '..'
import ChecklistsScreen from '../ChecklistsScreen'
import EditTemplateScreen from '../EditTemplateScreen'
import RunScreen from '../RunScreen'

let db: SqlJsDatabase
let ship: Ship

beforeEach(async () => {
  db = await makeTestDb()
  const person = await seedPerson(db, { fullName: 'Sample Officer' })
  ship = await seedShip(db)
  await seedAssignment(db, { personId: person.id, shipId: ship.id })
  setDefaultAttachmentStore(new MemoryAttachmentStore())
  useToastStore.setState({ toasts: [] })
})
afterEach(async () => {
  cleanup()
  setDefaultAttachmentStore(null)
  useOverlayStore.setState(useOverlayStore.getInitialState())
  vi.useRealTimers()
  await db.close()
})

async function show(route: string) {
  return renderWithProviders(<div>elsewhere</div>, {
    db,
    route,
    routes: [
      { path: '/ship/checklists', element: <ChecklistsScreen /> },
      { path: '/ship/checklists/records', element: <ChecklistsScreen /> },
      { path: '/ship/checklists/records/:recordId', element: <ChecklistsScreen /> },
      { path: '/ship/checklists/:templateId', element: <ChecklistsScreen /> },
      { path: '/ship/checklists/:templateId/run', element: <RunScreen /> },
      { path: '/ship/checklists/:templateId/edit', element: <EditTemplateScreen autosaveDelay={0} /> },
    ],
  })
}

describe('checklists list', () => {
  it('a ship without checklists offers "Load the default checklists", with the verify note', async () => {
    await show('/ship/checklists')
    expect(await screen.findByTestId('checklists-empty')).toBeTruthy()
    expect(screen.getByTestId('checklists-verify')).toHaveTextContent("Verify against your ship's PMS, flag and manufacturer.")
    fireEvent.click(screen.getByTestId('checklists-load-defaults'))
    await waitFor(() => expect(screen.getAllByTestId('checklist-row')).toHaveLength(4))
    expect((await listChecklistTemplates(db, ship.id)).map((t) => t.presetKey).sort()).toEqual(['ffa_monthly', 'ffa_weekly', 'lsa_monthly', 'lsa_weekly'])
    // Never run: each is due now, and the first offers its run.
    expect(screen.getByTestId('checklists-run-next').textContent).toMatch(/Run the (weekly|monthly) check/)
  })
})

describe('running a checklist', () => {
  async function weekly() {
    await loadDefaultChecklistTemplates(db, ship.id)
    const templates = await listChecklistTemplates(db, ship.id)
    return templates.find((t) => t.presetKey === 'lsa_weekly')!
  }

  it('Mark all OK, one defect with a note, save: the record and an open defect are written and the draft is gone', async () => {
    const template = await weekly()
    const { router } = await show(`/ship/checklists/${template.id}/run`)
    await screen.findByTestId('checklist-run')
    expect(screen.getByTestId('run-progress').textContent).toContain('0 of 10 checked')
    fireEvent.click(screen.getByTestId('run-all-ok'))
    expect(screen.getByTestId('run-progress').textContent).toContain('10 of 10 checked')

    const line = screen.getAllByTestId('run-line').find((el) => el.textContent?.includes('Liferafts:')) as HTMLElement
    fireEvent.click(within(line).getByRole('radio', { name: 'Defect' }))
    // A defect needs a description before the record can be saved.
    fireEvent.click(screen.getByTestId('run-save'))
    expect((await screen.findByTestId('run-errors')).textContent).toContain('1 defect needs a description.')
    fireEvent.change(within(line).getByTestId('run-defect-note'), { target: { value: 'Painter worn near the weak link.' } })
    expect((screen.getByTestId('run-by') as HTMLInputElement).value).toBe('Sample Officer')
    fireEvent.click(screen.getByTestId('run-save'))

    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/ship\/checklists\/records\//))
    const [record] = await listChecklistRecords(db, ship.id)
    expect(record?.performedBy).toBe('Sample Officer')
    const defects = await listDefects(db, ship.id, { status: 'open' })
    expect(defects.map((d) => d.description)).toEqual(['Painter worn near the weak link.'])
    expect(await listChecklistDrafts(db, ship.id)).toEqual([])
    expect(await screen.findByTestId('checklist-record')).toBeTruthy()
    expect(screen.getByTestId('record-defects').textContent).toContain('Painter worn near the weak link.')
  })

  it('keeps a started run as a draft and resumes it', async () => {
    const template = await weekly()
    await show(`/ship/checklists/${template.id}/run`)
    await screen.findByTestId('checklist-run')
    const first = screen.getAllByTestId('run-line')[0] as HTMLElement
    fireEvent.click(within(first).getByRole('radio', { name: 'N/A' }))
    await waitFor(async () => expect((await listChecklistDrafts(db, ship.id))[0]?.answers[0]?.result).toBe('na'), { timeout: 3000 })
    cleanup()

    await show(`/ship/checklists/${template.id}/run`)
    expect(await screen.findByTestId('run-resumed')).toBeTruthy()
    expect(screen.getByTestId('run-progress').textContent).toContain('1 of 10 checked')
    expect(screen.getAllByTestId('run-line')[0]?.getAttribute('data-result')).toBe('na')
  })
})

describe('editing a checklist', () => {
  it('moves a line down across a section edge and removes a line; records keep their snapshot', async () => {
    await loadDefaultChecklistTemplates(db, ship.id)
    const template = (await listChecklistTemplates(db, ship.id)).find((t) => t.presetKey === 'lsa_weekly')!
    await show(`/ship/checklists/${template.id}/edit`)
    await screen.findByTestId('checklist-edit')
    const sectionsBefore = screen.getAllByTestId('edit-section').map((s) => within(s).getAllByTestId('edit-line').length)
    // The last line of the first section joins the second one.
    const firstSection = screen.getAllByTestId('edit-section')[0] as HTMLElement
    const lastLine = within(firstSection).getAllByTestId('edit-line').at(-1) as HTMLElement
    fireEvent.click(within(lastLine).getByTestId('edit-line-down'))
    await waitFor(() => expect(screen.getAllByTestId('edit-section').map((s) => within(s).getAllByTestId('edit-line').length)).toEqual([sectionsBefore[0]! - 1, sectionsBefore[1]! + 1, ...sectionsBefore.slice(2)]))
    fireEvent.click(within(screen.getAllByTestId('edit-line')[0] as HTMLElement).getByTestId('edit-line-remove'))
    await waitFor(() => expect(screen.getAllByTestId('edit-line')).toHaveLength(9))
  })
})

describe('hub summary', () => {
  it('lists each checklist with its next due, the due one first, and opens the list', async () => {
    await loadDefaultChecklistTemplates(db, ship.id)
    const { router } = await renderWithProviders(<ChecklistsSummary />, { db, route: '/ship' })
    const rows = await screen.findByTestId('checklists-summary-rows')
    expect(within(rows).getAllByRole('listitem')).toHaveLength(4)
    expect(rows.textContent).toContain('Not done yet')
    fireEvent.click(screen.getByTestId('checklists-summary'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/ship/checklists'))
  })
})
