/**
 * Running a checklist (Phase 3, craft rules E4, E10, E15). Pure.
 *
 * - `allOkAnswers(lines)`: the one-tap "All OK" fill; then mark the exceptions with `setAnswer`.
 * - `blankAnswers(lines)`: every line unanswered (result null).
 * - `checklistProgress(answers)`: "7 of 12 checked" (answered lines / all lines), with counts per result.
 * - `answersToRecordItems(answers)`: the `items` of `completeChecklistRecord`; throws while a line
 *   is unanswered.
 * The in-progress state is a `ChecklistDraft`, kept with `saveChecklistDraft` so a started but
 * unsaved checklist can be resumed.
 */
import { ValidationError } from './errors'
import type { ChecklistRecordItemInput } from './schemas'
import type { ChecklistResult, ChecklistTemplateItem } from './types'

/** One line while the checklist is being filled in. `result: null` = not answered yet. */
export interface ChecklistAnswer {
  templateItemId: string | null
  /** Section heading of the line (display only). */
  section?: string | null
  text: string
  result: ChecklistResult | null
  note?: string | null
  /** Defects only. */
  lsaItemId?: string | null
  defectDescription?: string
}

/** A started, unsaved checklist (stored as a draft; see `saveChecklistDraft`). */
export interface ChecklistDraft {
  templateId: string
  performedDate?: string
  performedTime?: string | null
  performedBy?: string
  notes?: string | null
  answers: ChecklistAnswer[]
  /** ISO time the run was started. */
  startedAt: string
}

type Line = Pick<ChecklistTemplateItem, 'id' | 'text'> & Partial<Pick<ChecklistTemplateItem, 'section'>>

export function blankAnswers(lines: readonly Line[]): ChecklistAnswer[] {
  return lines.map((l) => ({ templateItemId: l.id, section: l.section ?? null, text: l.text, result: null }))
}

/** "All OK": every line OK. Pass existing answers to keep the exceptions already marked (defects and N/A). */
export function allOkAnswers(lines: readonly Line[], existing: readonly ChecklistAnswer[] = []): ChecklistAnswer[] {
  const byLine = new Map(existing.filter((a) => a.templateItemId).map((a) => [a.templateItemId, a]))
  return lines.map((l) => {
    const prior = byLine.get(l.id)
    if (prior && (prior.result === 'defect' || prior.result === 'na')) return prior
    return { ...(prior ?? { templateItemId: l.id, section: l.section ?? null, text: l.text }), result: 'ok' }
  })
}

export interface ChecklistSection<T> {
  /** The heading, or null for lines before the first heading. */
  section: string | null
  lines: Array<{ index: number; line: T }>
}

/** Groups lines (template lines or answers) under their section headings, in order (Miller: chunk long lists). */
export function groupBySection<T extends { section?: string | null }>(lines: readonly T[]): ChecklistSection<T>[] {
  const out: ChecklistSection<T>[] = []
  lines.forEach((line, index) => {
    const section = line.section?.trim() || null
    const last = out[out.length - 1]
    if (last && last.section === section) last.lines.push({ index, line })
    else out.push({ section, lines: [{ index, line }] })
  })
  return out
}

/** Changes one line's answer (by index); defect fields are dropped unless the result is a defect. */
export function setAnswer(answers: readonly ChecklistAnswer[], index: number, change: Partial<Omit<ChecklistAnswer, 'templateItemId' | 'text'>>): ChecklistAnswer[] {
  return answers.map((a, i) => {
    if (i !== index) return a
    const next = { ...a, ...change }
    if (next.result !== 'defect') {
      delete next.lsaItemId
      delete next.defectDescription
    }
    return next
  })
}

export interface ChecklistProgress {
  /** Lines answered (any result). */
  done: number
  total: number
  ok: number
  defect: number
  na: number
  complete: boolean
  /** 0–1. */
  fraction: number
}

/** Progress for "7 of 12 checked". */
export function checklistProgress(answers: readonly Pick<ChecklistAnswer, 'result'>[]): ChecklistProgress {
  const count = (r: ChecklistResult): number => answers.filter((a) => a.result === r).length
  const ok = count('ok')
  const defect = count('defect')
  const na = count('na')
  const done = ok + defect + na
  const total = answers.length
  return { done, total, ok, defect, na, complete: total > 0 && done === total, fraction: total === 0 ? 0 : done / total }
}

/** The record's lines. Throws `ValidationError` while any line is unanswered. */
export function answersToRecordItems(answers: readonly ChecklistAnswer[]): ChecklistRecordItemInput[] {
  const missing = answers.flatMap((a, i) => (a.result === null ? [`items.${i}: not answered`] : []))
  if (missing.length) throw new ValidationError('Checklist not finished', missing)
  return answers.map((a) => {
    const item: ChecklistRecordItemInput = { templateItemId: a.templateItemId, text: a.text, result: a.result as ChecklistResult, note: a.note ?? null }
    if (a.result === 'defect') {
      if (a.lsaItemId) item.lsaItemId = a.lsaItemId
      if (a.defectDescription?.trim()) item.defectDescription = a.defectDescription.trim()
    }
    return item
  })
}
