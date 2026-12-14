/**
 * Pure helpers for the inspection checklist screens: order by what is due (frequency of use, F20),
 * the status words, and moving template lines (up / down, across section boundaries).
 */
import type { StatusKind } from '@/design/components'
import type { ChecklistAnswer, ChecklistDraft } from '@/domain/checklistRun'
import { type ChecklistDue, checklistDue } from '@/domain/shipDue'
import type { ChecklistRecord, ChecklistRecordItem, ChecklistResult, ChecklistTemplate, ChecklistTemplateItem, Ymd } from '@/domain/types'

export type T = (key: string, options?: Record<string, unknown>) => string

export interface ChecklistEntry {
  template: ChecklistTemplate
  lastRecord: ChecklistRecord | null
  due: ChecklistDue
  /** A started, unsaved run (resume it). */
  draft: ChecklistDraft | null
}

export function buildEntries(
  rows: ReadonlyArray<{ template: ChecklistTemplate; lastRecord: ChecklistRecord | null }>,
  drafts: readonly ChecklistDraft[],
  today: Ymd,
): ChecklistEntry[] {
  const byTemplate = new Map(drafts.map((d) => [d.templateId, d]))
  return rows.map(({ template, lastRecord }) => ({ template, lastRecord, due: checklistDue(template, lastRecord, today), draft: byTemplate.get(template.id) ?? null }))
}

const DUE_RANK: Record<ChecklistDue['status'], number> = { overdue: 0, never_done: 1, due_soon: 2, ok: 3 }

/** The due checklist first: overdue, never done, due soon, then by days left; weekly before monthly on a tie. */
export function sortByDue(entries: readonly ChecklistEntry[]): ChecklistEntry[] {
  return [...entries].sort(
    (a, b) =>
      DUE_RANK[a.due.status] - DUE_RANK[b.due.status] ||
      a.due.daysLeft - b.due.daysLeft ||
      (a.template.frequency === b.template.frequency ? 0 : a.template.frequency === 'weekly' ? -1 : 1) ||
      a.template.position - b.template.position,
  )
}

/** The status placard of a checklist's next due: "Overdue 2 d", "Due today", "Due in 5 d", "Not done yet". */
export function dueChip(due: ChecklistDue, t: T): { kind: StatusKind; label: string } {
  switch (due.status) {
    case 'never_done':
      return { kind: 'due', label: t('ship-checks:due.never') }
    case 'overdue':
      return { kind: 'overdue', label: t('ship-checks:due.overdue', { count: Math.abs(due.daysLeft) }) }
    case 'due_soon':
      return { kind: 'due', label: due.daysLeft === 0 ? t('ship-checks:due.today') : t('ship-checks:due.inDays', { count: due.daysLeft }) }
    case 'ok':
      return { kind: 'ok', label: t('ship-checks:due.inDays', { count: due.daysLeft }) }
  }
}

/** The run button's words: "Run the weekly check" or, with a draft, "Continue the weekly check". */
export function runLabel(entry: Pick<ChecklistEntry, 'template' | 'draft'>, t: T): string {
  return t(entry.draft ? `ship-checks:run.continue.${entry.template.frequency}` : `ship-checks:run.start.${entry.template.frequency}`)
}

/** The placard of one line's result. */
export function resultChip(result: ChecklistResult, t: T): { kind: StatusKind; label: string } {
  if (result === 'ok') return { kind: 'ok', label: t('shipregister:checklists.results.ok') }
  if (result === 'defect') return { kind: 'overdue', label: t('shipregister:checklists.results.defect') }
  return { kind: 'neutral', label: t('shipregister:checklists.results.na') }
}

export interface ResultCounts {
  ok: number
  defect: number
  na: number
}

export function countResults(items: ReadonlyArray<Pick<ChecklistRecordItem, 'result'>>): ResultCounts {
  return {
    ok: items.filter((i) => i.result === 'ok').length,
    defect: items.filter((i) => i.result === 'defect').length,
    na: items.filter((i) => i.result === 'na').length,
  }
}

/**
 * Lines of the template in the order they are now, with the answers of a draft carried over by line id.
 * Lines added since the draft start unanswered; answers of lines deleted since are dropped.
 */
export function alignAnswers(lines: readonly ChecklistTemplateItem[], previous: readonly ChecklistAnswer[] = []): ChecklistAnswer[] {
  const byLine = new Map(previous.filter((a) => a.templateItemId).map((a) => [a.templateItemId, a]))
  return lines.map((line) => {
    const prior = byLine.get(line.id)
    const base: ChecklistAnswer = { templateItemId: line.id, section: line.section ?? null, text: line.text, result: null }
    return prior ? { ...prior, templateItemId: line.id, section: line.section ?? null, text: line.text } : base
  })
}

/** Index of each unanswered line, and of each defect that has no note yet (a defect asks for one). */
export function missingAnswers(answers: readonly ChecklistAnswer[]): { unanswered: number[]; defectsWithoutNote: number[] } {
  const unanswered: number[] = []
  const defectsWithoutNote: number[] = []
  answers.forEach((a, index) => {
    if (a.result === null) unanswered.push(index)
    else if (a.result === 'defect' && !a.note?.trim()) defectsWithoutNote.push(index)
  })
  return { unanswered, defectsWithoutNote }
}

/** Whether a run has anything worth keeping as a draft. */
export function hasProgress(answers: readonly ChecklistAnswer[]): boolean {
  return answers.some((a) => a.result !== null || Boolean(a.note?.trim()))
}

export type LineMove = { kind: 'swap'; toIndex: number } | { kind: 'join'; section: string | null } | null

/**
 * Moving a template line one step up or down. Inside its section the line swaps with its neighbour;
 * at the edge of a section it joins the neighbouring section instead (and stays in place), so a
 * line can travel through the whole list with the two buttons alone. Null at the ends of the list.
 */
export function lineMove(lines: ReadonlyArray<Pick<ChecklistTemplateItem, 'section'>>, index: number, direction: 'up' | 'down'): LineMove {
  const here = lines[index]
  if (!here) return null
  const step = direction === 'up' ? -1 : 1
  const neighbour = lines[index + step]
  if (!neighbour) return null
  const section = (s: string | null | undefined): string | null => s?.trim() || null
  if (section(neighbour.section) === section(here.section)) return { kind: 'swap', toIndex: index + step }
  return { kind: 'join', section: section(neighbour.section) }
}
