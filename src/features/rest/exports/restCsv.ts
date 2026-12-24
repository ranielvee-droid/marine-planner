import { formatTimeOfDay } from '@/domain/jobOrders'
import { type CsvValue, toCsvBytes } from '@/lib/csv'

import { decimalHours } from '../model'
import type { RestExportContext, RestRecordFile } from './record'

const number = (minutes: number | null): number | null => (minutes === null ? null : Number(decimalHours(minutes)))

/** One row per recorded day; days without a record are left out, so none can be read as a day of rest. */
export function restRecordCsv(record: RestRecordFile, { t, offsetLabel }: RestExportContext): { bytes: Uint8Array<ArrayBuffer>; pageCount: null } {
  const columns = ['date', 'ship', 'clock', 'length', 'work', 'rest', 'any24', 'any7', 'checks', 'confirmed', 'remarks'] as const
  const rows: CsvValue[][] = [columns.map((c) => t(`rest:record.csv.${c}`))]
  const days = record.pages.flatMap((page) => page.rows.filter((r) => r.kind === 'recorded').map((r) => ({ ...r, ship: page.ship })))
  days.sort((a, b) => a.day.localeCompare(b.day) || (b.offsetMinutes ?? 0) - (a.offsetMinutes ?? 0))
  for (const r of days) {
    rows.push([
      r.day,
      r.ship,
      offsetLabel(r.offsetMinutes ?? 0),
      number(r.length),
      r.work.map((w) => `${formatTimeOfDay(w.startMin)}-${formatTimeOfDay(w.endMin)}`).join('; '),
      number(r.rest),
      number(r.least24),
      number(r.least7),
      r.breaches.length > 0
        ? t('rest:record.csv.below', { rules: r.breaches.map((b) => t(`rest:record.belowRule.${b}`)).join(', ') })
        : t(r.incomplete ? 'rest:record.csv.incomplete' : 'rest:record.csv.ok'),
      t(r.confirmed ? 'rest:record.yes' : 'rest:record.no'),
      r.comment,
    ])
  }
  return { bytes: toCsvBytes(rows), pageCount: null }
}
