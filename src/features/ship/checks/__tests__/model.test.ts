import { describe, expect, it } from 'vitest'

import type { ChecklistAnswer, ChecklistDraft } from '@/domain/checklistRun'
import type { ChecklistRecord, ChecklistTemplate, ChecklistTemplateItem } from '@/domain/types'

import { alignAnswers, buildEntries, countResults, dueChip, hasProgress, lineMove, missingAnswers, resultChip, runLabel, sortByDue } from '../model'

const TODAY = '2026-12-14'
const t = (key: string, o?: Record<string, unknown>) => (o && 'count' in o ? `${key}:${String(o.count)}` : key)

function template(id: string, frequency: 'weekly' | 'monthly', position = 0): ChecklistTemplate {
  return { id, shipId: 's', kind: 'lsa', frequency, title: id, presetKey: null, position, createdAt: '', updatedAt: '' }
}
function record(templateId: string, performedDate: string): ChecklistRecord {
  return { id: `r-${templateId}`, shipId: 's', templateId, templateTitle: templateId, kind: 'lsa', frequency: 'weekly', performedDate, performedTime: null, zoneOffsetMinutes: 0, performedBy: 'A', notes: null, createdAt: '', updatedAt: '' }
}
function line(id: string, section: string | null, text = id): ChecklistTemplateItem {
  return { id, shipId: 's', templateId: 't', position: 0, section, text, linkedTypeKey: null, createdAt: '', updatedAt: '' }
}

describe('order by what is due (frequency of use, F20)', () => {
  it('puts overdue first, then never run, then due soon, then OK; weekly before monthly on a tie', () => {
    const entries = buildEntries(
      [
        { template: template('ok-monthly', 'monthly'), lastRecord: record('ok-monthly', '2026-12-10') },
        { template: template('soon-weekly', 'weekly'), lastRecord: record('soon-weekly', '2026-12-08') },
        { template: template('never', 'monthly'), lastRecord: null },
        { template: template('overdue-weekly', 'weekly'), lastRecord: record('overdue-weekly', '2026-12-01') },
      ],
      [],
      TODAY,
    )
    expect(sortByDue(entries).map((e) => e.template.id)).toEqual(['overdue-weekly', 'never', 'soon-weekly', 'ok-monthly'])
  })

  it('attaches the unsaved run of a template', () => {
    const draft: ChecklistDraft = { templateId: 'a', answers: [], startedAt: '2026-12-14T08:00:00Z' }
    const [entry] = buildEntries([{ template: template('a', 'weekly'), lastRecord: null }], [draft], TODAY)
    expect(entry?.draft).toBe(draft)
    expect(runLabel(entry!, t)).toBe('ship-checks:run.continue.weekly')
    expect(runLabel({ ...entry!, draft: null }, t)).toBe('ship-checks:run.start.weekly')
  })
})

describe('status words', () => {
  it('reads "Overdue 2 d", "Due today", "Due in 3 d" and "Not done yet"', () => {
    const [overdue, today, soon, never] = buildEntries(
      [
        { template: template('a', 'weekly'), lastRecord: record('a', '2026-12-05') },
        { template: template('b', 'weekly'), lastRecord: record('b', '2026-12-07') },
        { template: template('c', 'monthly'), lastRecord: record('c', '2026-11-17') },
        { template: template('d', 'weekly'), lastRecord: null },
      ],
      [],
      TODAY,
    )
    expect(dueChip(overdue!.due, t)).toEqual({ kind: 'overdue', label: 'ship-checks:due.overdue:2' })
    expect(dueChip(today!.due, t)).toEqual({ kind: 'due', label: 'ship-checks:due.today' })
    expect(dueChip(soon!.due, t)).toEqual({ kind: 'due', label: 'ship-checks:due.inDays:3' })
    expect(dueChip(never!.due, t)).toEqual({ kind: 'due', label: 'ship-checks:due.never' })
  })

  it('shows a defect as the overdue placard and N/A as neutral', () => {
    expect(resultChip('defect', t).kind).toBe('overdue')
    expect(resultChip('ok', t).kind).toBe('ok')
    expect(resultChip('na', t).kind).toBe('neutral')
    expect(countResults([{ result: 'ok' }, { result: 'defect' }, { result: 'ok' }, { result: 'na' }])).toEqual({ ok: 2, defect: 1, na: 1 })
  })
})

describe('running a checklist', () => {
  it('carries a draft over to the current lines: new lines start unanswered, removed lines drop out', () => {
    const previous: ChecklistAnswer[] = [
      { templateItemId: 'l1', text: 'old text', result: 'ok' },
      { templateItemId: 'gone', text: 'removed', result: 'defect', note: 'x' },
    ]
    const aligned = alignAnswers([line('l1', 'A', 'new text'), line('l2', 'B')], previous)
    expect(aligned).toEqual([
      { templateItemId: 'l1', section: 'A', text: 'new text', result: 'ok' },
      { templateItemId: 'l2', section: 'B', text: 'l2', result: null },
    ])
  })

  it('finds unanswered lines and defects without a note', () => {
    const answers: ChecklistAnswer[] = [
      { templateItemId: '1', text: 'a', result: 'ok' },
      { templateItemId: '2', text: 'b', result: null },
      { templateItemId: '3', text: 'c', result: 'defect', note: '  ' },
      { templateItemId: '4', text: 'd', result: 'defect', note: 'Frayed' },
    ]
    expect(missingAnswers(answers)).toEqual({ unanswered: [1], defectsWithoutNote: [2] })
    expect(hasProgress(answers)).toBe(true)
    expect(hasProgress([{ templateItemId: '1', text: 'a', result: null }])).toBe(false)
  })
})

describe('moving template lines with Move up / Move down', () => {
  const lines = [line('a', 'One'), line('b', 'One'), line('c', 'Two'), line('d', null)]
  it('swaps inside a section', () => {
    expect(lineMove(lines, 0, 'down')).toEqual({ kind: 'swap', toIndex: 1 })
    expect(lineMove(lines, 1, 'up')).toEqual({ kind: 'swap', toIndex: 0 })
  })
  it('joins the neighbouring section at a section edge', () => {
    expect(lineMove(lines, 1, 'down')).toEqual({ kind: 'join', section: 'Two' })
    expect(lineMove(lines, 2, 'up')).toEqual({ kind: 'join', section: 'One' })
    expect(lineMove(lines, 2, 'down')).toEqual({ kind: 'join', section: null })
  })
  it('stops at the ends of the list', () => {
    expect(lineMove(lines, 0, 'up')).toBeNull()
    expect(lineMove(lines, 3, 'down')).toBeNull()
  })
})
