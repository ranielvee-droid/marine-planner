/** Defects of the current ship (pure): open first, then closed; each with what it is linked to. */
import type { LsaItemWithDues } from '@/data/repositories'
import type { DefectRecordLink } from '@/data/ship/defectLinks'
import type { Defect, LsaItem } from '@/domain/types'
import { compareYmd } from '@/domain/ymd'

import { itemTypeLabel, type Translate } from '../register/labels'

export interface DefectEntry {
  defect: Defect
  /** The equipment it names, if it still exists. */
  item: LsaItem | null
  /** "Liferaft (Boat deck, port)". */
  itemLabel: string | null
  /** The checklist line that found it, if the record still exists. */
  link: DefectRecordLink | null
}

export function equipmentLabel(item: Pick<LsaItem, 'typeKey' | 'customType' | 'location'>, t: Translate): string {
  const type = itemTypeLabel(item, t)
  const location = item.location.trim()
  return location ? t('ship-equipment:defects.itemAt', { item: type, location }) : type
}

export function toDefectEntries(defects: readonly Defect[], items: readonly LsaItemWithDues[], links: ReadonlyMap<string, DefectRecordLink>, t: Translate): DefectEntry[] {
  const byId = new Map(items.map((x) => [x.item.id, x.item]))
  return defects.map((defect) => {
    const item = defect.lsaItemId ? (byId.get(defect.lsaItemId) ?? null) : null
    return {
      defect,
      item,
      itemLabel: item ? equipmentLabel(item, t) : null,
      link: defect.checklistRecordItemId ? (links.get(defect.checklistRecordItemId) ?? null) : null,
    }
  })
}

/** Open (newest opened first), then closed (newest closed first). */
export function defectSections(entries: readonly DefectEntry[]): { open: DefectEntry[]; closed: DefectEntry[] } {
  const open = entries.filter((e) => e.defect.closedDate === null).sort((a, b) => compareYmd(b.defect.openedDate, a.defect.openedDate) || b.defect.createdAt.localeCompare(a.defect.createdAt))
  const closed = entries
    .filter((e) => e.defect.closedDate !== null)
    .sort((a, b) => compareYmd(b.defect.closedDate as string, a.defect.closedDate as string) || compareYmd(b.defect.openedDate, a.defect.openedDate))
  return { open, closed }
}
