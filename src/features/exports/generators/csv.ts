/**
 * The certificate register as CSV (RFC 4180, UTF-8 with BOM for Excel). Formula injection is
 * neutralised by `@/lib/csv`. Dates are ISO `YYYY-MM-DD`; the category is its own column.
 */
import { type CsvValue, toCsvBytes } from '@/lib/csv'

import type { ExportContext, ExportData, ExportResult, RegisterOptions } from '../model'
import { registerRows } from './rows'

export function registerCsvHeader(t: ExportContext['t']): string[] {
  return [
    t('exports:columns.category'),
    t('exports:columns.type'),
    t('exports:columns.title'),
    t('exports:columns.number'),
    t('exports:columns.issuingAuthority'),
    t('exports:columns.place'),
    t('exports:columns.issuedIso'),
    t('exports:columns.expiresIso'),
    t('exports:columns.status'),
    t('exports:columns.original'),
    t('exports:columns.notes'),
  ]
}

export function generateRegisterCsv(data: Pick<ExportData, 'certificates'>, options: RegisterOptions, ctx: ExportContext): Promise<ExportResult> {
  const rows: CsvValue[][] = [registerCsvHeader(ctx.t)]
  for (const r of registerRows(data.certificates, options, ctx)) {
    rows.push([r.category, r.type, r.title, r.number, r.issuingAuthority, r.place, r.issued, r.expires, r.status, r.original, r.notes])
  }
  return Promise.resolve({ bytes: toCsvBytes(rows), pageCount: null })
}
