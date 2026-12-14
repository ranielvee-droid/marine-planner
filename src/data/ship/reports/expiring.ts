/** "Expiring in the next N days" (lead interpretation 7): on screen, PDF and CSV. */
import { type AlertSettings, type ExpiringEntry, expiringWithin } from '@/domain/shipDue'
import { addDaysYmd } from '@/domain/ymd'
import { type CsvValue, toCsvBytes } from '@/lib/csv'
import type { ShipRegisterSnapshot } from '../register'
import { entryStatusWord, entryTitle, overrideWord } from './labels'
import { REPORT_CSV_MIME, REPORT_PDF_MIME, type ReportContext, type ReportResult, dateCell, reportFileName, textCell } from './model'
import { safeRows, startPdf } from './pdfShared'

/** Choices the screen offers (or any whole number of days, 1–3650). */
export const EXPIRING_DAY_CHOICES = [30, 60, 90, 180] as const

export interface ExpiringRow {
  entry: ExpiringEntry
  source: string
  title: string
  location: string
  date: string
  daysLeft: number
  status: string
  /** "Out of service" / "Landed for service", or ''. */
  flag: string
}

/** The rows: everything due within `days` of `ctx.today`, overdue first (by date). */
export function expiringRows(register: Pick<ShipRegisterSnapshot, 'items' | 'certificates' | 'checklists'>, days: number, alerts: AlertSettings, ctx: Pick<ReportContext, 't' | 'today'>): ExpiringRow[] {
  const entries = expiringWithin({ items: register.items, certificates: register.certificates, checklists: register.checklists }, ctx.today, days, alerts)
  return entries.map((entry) => ({
    entry,
    source: ctx.t(`shipregister:reports.sources.${entry.source}`),
    title: entryTitle(entry, ctx.t),
    location: entry.item?.location ?? '',
    date: entry.date,
    daysLeft: entry.daysLeft,
    status: entryStatusWord(entry, ctx.t),
    flag: entry.flag ? overrideWord(entry.flag, ctx.t) : '',
  }))
}

function header(ctx: ReportContext, iso: boolean): string[] {
  const c = (k: string): string => ctx.t(`shipregister:reports.columns.${k}`)
  return [c('source'), c('what'), c('location'), iso ? c('dueIso') : c('due'), c('days'), c('status'), c('flag')]
}

export function generateExpiringCsv(rows: readonly ExpiringRow[], days: number, ctx: ReportContext): ReportResult {
  const out: CsvValue[][] = [header(ctx, true)]
  for (const r of rows) out.push([r.source, r.title, r.location, r.date, r.daysLeft, r.status, r.flag])
  return { bytes: toCsvBytes(out), pageCount: null, fileName: reportFileName('expiring', ctx.today, 'csv', days), mime: REPORT_CSV_MIME }
}

export async function generateExpiringPdf(rows: readonly ExpiringRow[], days: number, ctx: ReportContext): Promise<ReportResult> {
  const pdf = await startPdf(ctx, ctx.t('shipregister:reports.expiring.title', { days }))
  const until = addDaysYmd(ctx.today, days) ?? ctx.today
  pdf.text(ctx.t('shipregister:reports.expiring.subtitle', { date: dateCell(until, ctx) }))
  if (rows.length === 0) pdf.text(ctx.t('shipregister:reports.none'))
  else {
    pdf.table({
      columns: [
        { header: header(ctx, false)[0] ?? '', width: 1.3 },
        { header: header(ctx, false)[1] ?? '', width: 3 },
        { header: header(ctx, false)[2] ?? '', width: 1.6 },
        { header: header(ctx, false)[3] ?? '', width: 1.3 },
        { header: header(ctx, false)[4] ?? '', width: 0.7, align: 'right' },
        { header: header(ctx, false)[5] ?? '', width: 1.1 },
        { header: header(ctx, false)[6] ?? '', width: 1.2 },
      ],
      rows: safeRows(rows.map((r) => [r.source, r.title, textCell(r.location), dateCell(r.date, ctx), String(r.daysLeft), r.status, r.flag || ctx.t('shipregister:overrides.none')])),
    })
  }
  const bytes = await pdf.save()
  return { bytes, pageCount: pdf.pageCount, fileName: reportFileName('expiring', ctx.today, 'pdf', days), mime: REPORT_PDF_MIME }
}
