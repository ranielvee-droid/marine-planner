/**
 * The Ship hub's sections (pure): Equipment, Checklists, Ship certificates, Defects and Reports, each with
 * a short status summary. What is due comes first (frequency of use, craft rule F20); Reports stays last.
 */
import { type ShipDueSoon, attentionWindows, checklistDue, dueStatusKind, shipCertificateStatus, surveyWindows } from '@/domain/shipDue'
import type { StatusKind } from '@/domain/status'
import type { Ymd } from '@/domain/types'

import { needsAttention, registerSummary, toEntries } from '../equipment/model'
import type { Translate } from '../register/labels'
import type { ShipRegisterData } from '../register/useShipRegister'

export type SectionKey = 'equipment' | 'checklists' | 'certificates' | 'defects' | 'reports'

export interface SectionSummary {
  key: SectionKey
  href: string
  title: string
  /** Short facts ("2 expired or overdue", "29 items"); the first is the most urgent. */
  facts: string[]
  /** The worst status as a placard, or none (defects, reports, an empty section). */
  chip: { kind: StatusKind; label: string } | null
  /** 0 past due, 1 due soon or open work, 2 nothing tracked yet, 3 all well; Reports 9. */
  rank: number
}

const RANK: Record<StatusKind, number> = { overdue: 0, due: 1, neutral: 2, info: 2, ok: 3 }

export function sectionSummaries(data: ShipRegisterData, today: Ymd, rule: ShipDueSoon, t: Translate): SectionSummary[] {
  const out: SectionSummary[] = []

  // Equipment (LSA / FFA)
  const entries = toEntries(data.items, today, rule, t)
  const eq = registerSummary(entries)
  const eqFacts: string[] = []
  if (eq.overdue > 0) eqFacts.push(t('ship-equipment:hub.equipmentOverdue', { count: eq.overdue }))
  if (eq.dueSoon > 0) eqFacts.push(t('ship-equipment:hub.equipmentDueSoon', { count: eq.dueSoon }))
  if (eq.flagged > 0) eqFacts.push(t('ship-equipment:hub.equipmentFlagged', { count: eq.flagged }))
  eqFacts.push(eq.total > 0 ? t('ship-equipment:hub.equipmentTotal', { count: eq.total }) : t('ship-equipment:hub.equipmentNone'))
  // The placard: the worst past-due or due-soon word; otherwise OK while anything is dated, else No date.
  const attention = entries.filter((e) => needsAttention(e))
  const anyOk = entries.some((e) => e.status.flag === null && e.status.status === 'ok')
  const worstWord = attention.length > 0 ? (eq.worst?.status.status ?? null) : anyOk ? 'ok' : entries.length > 0 ? 'no_date' : null
  const eqKind = worstWord ? dueStatusKind(worstWord) : null
  out.push({
    key: 'equipment',
    href: '/ship/equipment',
    title: t('ship-equipment:hub.equipment'),
    facts: eqFacts,
    chip: worstWord && eqKind ? { kind: eqKind, label: t(`shipregister:dueStatus.${worstWord}`) } : null,
    rank: eqKind ? RANK[eqKind] : 2,
  })

  // Checklists
  const dues = data.checklists.map(({ template, lastRecord }) => ({ template, due: checklistDue(template, lastRecord, today) }))
  const order = { overdue: 0, never_done: 1, due_soon: 1, ok: 3 } as const
  const sorted = [...dues].sort((a, b) => order[a.due.status] - order[b.due.status] || a.due.daysLeft - b.due.daysLeft)
  const worstCheck = sorted[0] ?? null
  const overdueChecks = dues.filter((d) => d.due.status === 'overdue').length
  const soonChecks = dues.filter((d) => d.due.status === 'due_soon' || d.due.status === 'never_done').length
  const checkFacts: string[] = []
  if (dues.length === 0) checkFacts.push(t('ship-equipment:hub.checklistsNone'))
  else {
    if (overdueChecks > 0) checkFacts.push(t('ship-equipment:hub.checklistsOverdue', { count: overdueChecks }))
    if (soonChecks > 0) checkFacts.push(t('ship-equipment:hub.checklistsDueSoon', { count: soonChecks }))
    if (worstCheck) checkFacts.push(t('ship-equipment:hub.checklistsNext', { title: worstCheck.template.title }))
  }
  out.push({
    key: 'checklists',
    href: '/ship/checklists',
    title: t('ship-equipment:hub.checklists'),
    facts: checkFacts,
    chip: worstCheck ? { kind: worstCheck.due.kind, label: t(`shipregister:checklists.status.${worstCheck.due.status}`) } : null,
    rank: worstCheck ? RANK[worstCheck.due.kind] : 2,
  })

  // Ship certificates (and their survey windows)
  const statuses = data.certificates.map((c) => shipCertificateStatus(c, today, rule))
  const expired = statuses.filter((s) => s.status === 'expired').length
  const expiring = statuses.filter((s) => s.status === 'expiring_soon').length
  const windows = data.certificates.flatMap((c) => attentionWindows(surveyWindows(c, today)))
  const open = windows.filter((w) => w.status === 'open').length
  const missed = windows.filter((w) => w.status === 'missed').length
  const certFacts: string[] = []
  if (expired > 0) certFacts.push(t('ship-equipment:hub.certificatesExpired', { count: expired }))
  if (missed > 0) certFacts.push(t('ship-equipment:hub.windowsMissed', { count: missed }))
  if (expiring > 0) certFacts.push(t('ship-equipment:hub.certificatesExpiring', { count: expiring }))
  if (open > 0) certFacts.push(t('ship-equipment:hub.windowsOpen', { count: open }))
  certFacts.push(data.certificates.length > 0 ? t('ship-equipment:hub.certificatesTotal', { count: data.certificates.length }) : t('ship-equipment:hub.certificatesNone'))
  const certChip: SectionSummary['chip'] =
    data.certificates.length === 0
      ? null
      : expired > 0
        ? { kind: 'overdue', label: t('shipregister:certStatus.expired') }
        : missed > 0
          ? { kind: 'overdue', label: t('shipregister:surveyStatus.missed') }
          : expiring > 0
            ? { kind: 'due', label: t('shipregister:certStatus.expiring_soon') }
            : open > 0
              ? { kind: 'due', label: t('ship-equipment:hub.windowOpenWord') }
              : { kind: 'ok', label: t('shipregister:certStatus.valid') }
  out.push({ key: 'certificates', href: '/ship/certificates', title: t('ship-equipment:hub.certificates'), facts: certFacts, chip: certChip, rank: certChip ? RANK[certChip.kind] : 2 })

  // Defects (incomplete work stays visible, craft rule E4)
  const openDefects = data.defects.filter((d) => d.closedDate === null).length
  const closedDefects = data.defects.length - openDefects
  out.push({
    key: 'defects',
    href: '/ship/defects',
    title: t('ship-equipment:hub.defects'),
    facts: [
      openDefects > 0 ? t('ship-equipment:hub.defectsOpen', { count: openDefects }) : t('ship-equipment:hub.defectsNoneOpen'),
      ...(closedDefects > 0 ? [t('ship-equipment:hub.defectsClosed', { count: closedDefects })] : []),
    ],
    chip: null,
    rank: openDefects > 0 ? 1 : 3,
  })

  // Most urgent first; ties keep the order above. Reports always last.
  const sortedSections = out.map((s, i) => ({ s, i })).sort((a, b) => a.s.rank - b.s.rank || a.i - b.i).map((x) => x.s)
  sortedSections.push({ key: 'reports', href: '/ship/reports', title: t('ship-equipment:hub.reports'), facts: [t('ship-equipment:hub.reportsBody')], chip: null, rank: 9 })
  return sortedSections
}
