/**
 * Where each defect of a ship came from (Phase 3, craft rule E16 "uniform connectedness"): the
 * checklist record whose line found it. Read-only, one query for the whole ship, so the defects
 * screen can link "Found on Weekly LSA inspection, 07 Dec 2026" without loading every record.
 */
import type { Executor } from '@/data/repositories/_shared'
import type { ChecklistFrequency, LsaCategory, Ymd } from '@/domain/types'

export interface DefectRecordLink {
  /** The checklist line (`checklist_record_item.id`) the defect points at. */
  recordItemId: string
  recordId: string
  /** Snapshot of the checklist's title when it was run. */
  templateTitle: string
  kind: LsaCategory
  frequency: ChecklistFrequency
  performedDate: Ymd
  /** The line's text (snapshot). */
  lineText: string
}

interface LinkRow {
  record_item_id: string
  record_id: string
  template_title: string
  kind: string
  frequency: string
  performed_date: string
  line_text: string
}

/** Every checklist line of `shipId` that a defect points at, by line id. */
export async function listDefectRecordLinks(db: Executor, shipId: string): Promise<Map<string, DefectRecordLink>> {
  const rows = await db.query<LinkRow>(
    `SELECT ri.id AS record_item_id, r.id AS record_id, r.template_title, r.kind, r.frequency, r.performed_date, ri.text AS line_text
       FROM defect d
       JOIN checklist_record_item ri ON ri.id = d.checklist_record_item_id AND ri.ship_id = d.ship_id
       JOIN checklist_record r ON r.id = ri.record_id AND r.ship_id = ri.ship_id
      WHERE d.ship_id = ?`,
    [shipId],
  )
  const out = new Map<string, DefectRecordLink>()
  for (const row of rows) {
    out.set(row.record_item_id, {
      recordItemId: row.record_item_id,
      recordId: row.record_id,
      templateTitle: row.template_title,
      kind: row.kind === 'ffa' ? 'ffa' : 'lsa',
      frequency: row.frequency === 'monthly' ? 'monthly' : 'weekly',
      performedDate: row.performed_date,
      lineText: row.line_text,
    })
  }
  return out
}

/** In-app route of a checklist record (the checklists screens register it). */
export const shipChecklistRecordHref = (recordId: string): string => `/ship/checklists/records/${encodeURIComponent(recordId)}`
/** In-app route of a defect. */
export const shipDefectHref = (defectId: string): string => `/ship/defects/${encodeURIComponent(defectId)}`
