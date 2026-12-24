/**
 * The month as a file. One page per ship: the days recorded under another contract belong on that ship's
 * record. Light (no PDF code): the two writers are loaded when a file is made.
 */
import type { Executor } from '@/data/repositories'
import { assignmentsRepo, shipsRepo } from '@/data/repositories'
import type { Translate } from '@/features/exports/model'
import type { Ymd } from '@/domain/types'

import { type ExportRow, type Month, type MonthInput, exportRows } from '../model'
import type { RestData } from '../useRestData'

export interface RestRecordPage {
  ship: string
  imo: string
  flag: string
  rank: string
  /** null: no watch schedule is known for this contract. */
  watchkeeper: boolean | null
  rows: ExportRow[]
}

export interface RestRecordFile {
  seafarer: string
  month: Month
  pages: RestRecordPage[]
}

export interface RestExportContext {
  t: Translate
  monthName: string
  dayLabel: (day: Ymd) => string
  offsetLabel: (minutes: number) => string
  hours: (minutes: number) => string
  /** The date the file is made, as the reader writes dates. */
  madeOn: string
  now: () => Date
}

export type RestExportFormat = 'pdf' | 'csv'

/** `Rest-hours_2026-12.pdf`: the type and the month only, never a name. */
export function restFileName(month: Month, format: RestExportFormat): string {
  return `Rest-hours_${month}.${format}`
}

const blank = (row: ExportRow): ExportRow => ({ ...row, kind: 'missing', assignmentId: null, offsetMinutes: null, work: [], rests: [], rest: null, least24: null, least7: null, breaches: [], incomplete: false, confirmed: false, comment: '' })

export async function buildRecord(db: Executor, data: RestData, input: MonthInput): Promise<RestRecordFile> {
  const rows = exportRows(input)
  const recorded = rows.filter((r) => r.kind === 'recorded')
  const contracts = [...new Set(recorded.map((r) => r.assignmentId))]
  const pages: RestRecordPage[] = []
  for (const id of contracts.length > 0 ? contracts : [data.assignment?.id ?? null]) {
    const assignment = id === null ? null : id === data.assignment?.id ? data.assignment : await assignmentsRepo.get(db, id)
    const ship = assignment ? (assignment.id === data.assignment?.id ? data.ship : await shipsRepo.get(db, assignment.shipId)) : null
    const schedule = assignment !== null && assignment.id === data.assignment?.id ? data.schedule : null
    pages.push({
      ship: ship?.name ?? '',
      imo: ship?.imo ?? '',
      flag: ship?.flag ?? '',
      rank: assignment?.rank || (data.person?.rank ?? ''),
      watchkeeper: schedule ? schedule.pattern !== 'none' : null,
      rows: contracts.length < 2 ? rows : rows.map((r) => (r.kind === 'recorded' && r.assignmentId !== id ? blank(r) : r)),
    })
  }
  return { seafarer: data.person?.fullName ?? '', month: input.month, pages }
}

export async function writeRecord(record: RestRecordFile, format: RestExportFormat, ctx: RestExportContext): Promise<{ bytes: Uint8Array<ArrayBuffer>; pageCount: number | null }> {
  if (format === 'pdf') return (await import('./restPdf')).restRecordPdf(record, ctx)
  return (await import('./restCsv')).restRecordCsv(record, ctx)
}
