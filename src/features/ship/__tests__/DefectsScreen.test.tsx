import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { completeChecklistRecord, createChecklistTemplate, createDefect, createLsaItem, getDefect, listDefects } from '@/data/repositories'
import { listDefectRecordLinks } from '@/data/ship/defectLinks'
import { useToastStore } from '@/design/components'
import { todayYmd } from '@/lib/dates'
import { makeTestDb, renderWithProviders, seedAssignment } from '@/test/utils'

import DefectsScreen from '../defects/DefectsScreen'

let db: SqlJsDatabase
let shipId: string
const today = todayYmd(0)

const routes = [
  { path: '/ship/defects', element: <DefectsScreen autosaveDelay={0} /> },
  { path: '/ship/defects/new', element: <DefectsScreen autosaveDelay={0} /> },
  { path: '/ship/defects/:defectId', element: <DefectsScreen autosaveDelay={0} /> },
]

beforeEach(async () => {
  db = await makeTestDb()
  useToastStore.setState({ toasts: [] })
  shipId = (await seedAssignment(db)).shipId
})
afterEach(async () => {
  cleanup()
  await db.close()
})

/** A weekly check that found a defect on the liferaft, and one defect already closed. */
async function seed() {
  const raft = await createLsaItem(db, { shipId, typeKey: 'liferaft', location: 'Boat deck, port' })
  const weekly = await createChecklistTemplate(db, { shipId, kind: 'lsa', frequency: 'weekly', title: 'Weekly LSA inspection', items: [{ text: 'Liferaft painter made fast' }] })
  const run = await completeChecklistRecord(db, {
    templateId: weekly.template.id,
    performedDate: today,
    performedBy: 'Sample Officer',
    items: [{ templateItemId: weekly.items[0]!.id, result: 'defect', lsaItemId: raft.item.id, defectDescription: 'Painter worn near the weak link.' }],
  })
  const closed = await createDefect(db, { shipId, openedDate: today, description: 'Lifebuoy light does not flash.' })
  await db.run('UPDATE defect SET closed_date = ?, closing_note = ? WHERE id = ?', [today, 'Battery renewed.', closed.id])
  return { raft, open: run.defects[0]!, record: run.record }
}

describe('defect links', () => {
  it('reads the checklist record each defect came from', async () => {
    const { open, record } = await seed()
    const links = await listDefectRecordLinks(db, shipId)
    expect(links.get(open.checklistRecordItemId as string)).toMatchObject({ recordId: record.id, templateTitle: 'Weekly LSA inspection', performedDate: today, frequency: 'weekly', kind: 'lsa' })
    expect(links.size).toBe(1)
  })
})

describe('DefectsScreen', () => {
  it('shows a designed empty state with an Add action', async () => {
    await renderWithProviders(<div />, { db, route: '/ship/defects', routes })
    expect(await screen.findByTestId('defects-empty')).toBeInTheDocument()
    expect(screen.getByTestId('defect-add-first')).toHaveTextContent('Add defect')
  })

  it('lists open defects first, then closed', async () => {
    await seed()
    await renderWithProviders(<div />, { db, route: '/ship/defects', routes })
    const open = await screen.findByTestId('defect-group-open')
    expect(within(open).getAllByTestId('defect-row')).toHaveLength(1)
    expect(within(open).getByText('Painter worn near the weak link.')).toBeInTheDocument()
    expect(within(open).getByText('Liferaft (Boat deck, port)')).toBeInTheDocument()
    expect(within(screen.getByTestId('defect-group-closed')).getAllByTestId('defect-row')).toHaveLength(1)
  })

  it('links to the equipment and the checklist record, and closes with a date and a note', async () => {
    const { open, record, raft } = await seed()
    const { router } = await renderWithProviders(<div />, { db, route: `/ship/defects/${open.id}`, routes })
    expect(await screen.findByTestId('defect-link-item')).toHaveTextContent('Liferaft (Boat deck, port)')
    expect(screen.getByTestId('defect-link-record')).toHaveTextContent('Weekly LSA inspection')
    fireEvent.click(screen.getByTestId('defect-close'))
    fireEvent.click(await screen.findByTestId('defect-close-save'))
    expect(await screen.findByText('Say how it was put right.')).toBeInTheDocument()
    fireEvent.change(screen.getByTestId('defect-closing-note'), { target: { value: 'Painter renewed and made fast.' } })
    fireEvent.click(screen.getByTestId('defect-close-save'))
    await waitFor(async () => expect(await getDefect(db, open.id)).toMatchObject({ closedDate: today, closingNote: 'Painter renewed and made fast.' }))
    expect(await screen.findByTestId('defect-closed')).toHaveTextContent('Painter renewed and made fast.')
    fireEvent.click(within(screen.getByTestId('defect-link-record')).getByRole('button'))
    await waitFor(() => expect(router.state.location.pathname).toBe(`/ship/checklists/records/${record.id}`))
    expect(raft.item.id).toBeTruthy()
  })

  it('adds a defect by hand, linked to the equipment from ?item=', async () => {
    const { raft } = await seed()
    const { router } = await renderWithProviders(<div />, { db, route: `/ship/defects/new?item=${raft.item.id}`, routes })
    fireEvent.click(await screen.findByTestId('defect-new-submit'))
    expect(await screen.findByText('Describe the defect.')).toBeInTheDocument()
    fireEvent.change(screen.getByTestId('defect-new-description'), { target: { value: 'Container band loose.' } })
    fireEvent.click(screen.getByTestId('defect-new-submit'))
    await waitFor(async () => expect((await listDefects(db, shipId)).find((d) => d.description === 'Container band loose.')).toMatchObject({ lsaItemId: raft.item.id, openedDate: today, closedDate: null }))
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/ship\/defects\/[^/]+$/))
  })
})
