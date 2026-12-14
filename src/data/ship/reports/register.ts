/** The full LSA/FFA register: PDF (A4 landscape, grouped by category and location) and CSV (one row per tracked date). */
import { type AlertSettings, dueStatus, itemStatus, quantityByType } from '@/domain/shipDue'
import { LSA_CATEGORIES } from '@/domain/types'
import { type CsvValue, toCsvBytes } from '@/lib/csv'
import type { LsaItemWithDues } from '@/data/repositories/lsaItems'
import { categoryName, dueName, overrideWord, typeLabel } from './labels'
import { REPORT_CSV_MIME, REPORT_PDF_MIME, type ReportContext, type ReportResult, dateCell, numberCell, reportFileName, textCell } from './model'
import { safeRows, startPdf } from './pdfShared'

const col = (ctx: ReportContext, k: string): string => ctx.t(`shipregister:reports.columns.${k}`)

export function generateRegisterCsv(items: readonly LsaItemWithDues[], alerts: AlertSettings, ctx: ReportContext): ReportResult {
  const keys = ['category', 'type', 'location', 'quantity', 'serial', 'makeModel', 'manufacturedIso', 'trackedDate', 'mode', 'interval', 'lastDoneIso', 'nextDueIso', 'status', 'itemStatus', 'flag', 'notes']
  const rows: CsvValue[][] = [keys.map((k) => col(ctx, k))]
  for (const { item, dues } of items) {
    const overall = itemStatus(item, dues, ctx.today, alerts)
    const base: CsvValue[] = [categoryName(item.category, ctx.t), typeLabel(item, ctx.t), item.location, item.quantity, item.serialNumber ? numberCell(item.serialNumber, ctx) : '', item.makeModel ?? '', item.manufactureDate ?? '']
    const tail: CsvValue[] = [ctx.t(`shipregister:dueStatus.${overall.status}`), overrideWord(item.statusOverride, ctx.t), item.notes ?? '']
    if (dues.length === 0) rows.push([...base, '', '', '', '', '', ctx.t('shipregister:dueStatus.no_date'), ...tail])
    for (const due of dues) {
      const s = dueStatus(due, ctx.today, alerts)
      rows.push([
        ...base,
        dueName(due, ctx.t),
        ctx.t(`shipregister:dueModes.${due.mode}`),
        due.mode === 'interval' ? due.intervalMonths : null,
        due.mode === 'interval' ? (due.lastDoneDate ?? '') : '',
        s.nextDue ?? '',
        ctx.t(`shipregister:dueStatus.${s.status}`),
        ...tail,
      ])
    }
  }
  return { bytes: toCsvBytes(rows), pageCount: null, fileName: reportFileName('register', ctx.today, 'csv'), mime: REPORT_CSV_MIME }
}

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })

export async function generateRegisterPdf(items: readonly LsaItemWithDues[], alerts: AlertSettings, ctx: ReportContext): Promise<ReportResult> {
  const pdf = await startPdf(ctx, ctx.t('shipregister:reports.register.title'), { landscape: true })
  if (items.length === 0) pdf.text(ctx.t('shipregister:reports.none'))
  const columns = [
    { header: col(ctx, 'type'), width: 2 },
    { header: col(ctx, 'quantity'), width: 0.6, align: 'right' as const },
    { header: col(ctx, 'serial'), width: 1.4 },
    { header: col(ctx, 'makeModel'), width: 1.5 },
    { header: col(ctx, 'manufactured'), width: 1.1 },
    { header: col(ctx, 'dates'), width: 3.2 },
    { header: col(ctx, 'status'), width: 1 },
    { header: col(ctx, 'flag'), width: 1.2 },
  ]
  for (const category of LSA_CATEGORIES) {
    const inCategory = items.filter((i) => i.item.category === category)
    if (inCategory.length === 0) continue
    pdf.heading(categoryName(category, ctx.t), 2)
    const locations = [...new Set(inCategory.map((i) => i.item.location.trim()))].sort((a, b) => collator.compare(a, b))
    for (const location of locations) {
      pdf.heading(textCell(location), 3)
      const rows = inCategory
        .filter((i) => i.item.location.trim() === location)
        .map(({ item, dues }) => {
          const overall = itemStatus(item, dues, ctx.today, alerts)
          const lines = dues.map((due) => {
            const next = dueStatus(due, ctx.today, alerts).nextDue
            return next ? ctx.t('shipregister:reports.dueLine', { due: dueName(due, ctx.t), date: dateCell(next, ctx) }) : ctx.t('shipregister:reports.dueLineNoDate', { due: dueName(due, ctx.t) })
          })
          return [
            typeLabel(item, ctx.t),
            String(item.quantity),
            numberCell(item.serialNumber, ctx),
            textCell(item.makeModel),
            dateCell(item.manufactureDate, ctx),
            lines.length ? lines.join('\n') : '–',
            ctx.t(`shipregister:dueStatus.${overall.status}`),
            overrideWord(item.statusOverride, ctx.t),
          ]
        })
      pdf.table({ columns, rows: safeRows(rows) })
    }
  }
  const totals = quantityByType(items.map((i) => i.item))
  if (totals.length > 0) {
    pdf.heading(ctx.t('shipregister:reports.register.totals'), 2)
    pdf.table({
      columns: [
        { header: col(ctx, 'category'), width: 1.4 },
        { header: col(ctx, 'type'), width: 2.4 },
        { header: col(ctx, 'location'), width: 4 },
        { header: col(ctx, 'total'), width: 0.8, align: 'right' },
      ],
      rows: safeRows(totals.map((g) => [categoryName(g.category, ctx.t), typeLabel(g, ctx.t), g.locations.join(', ') || '–', String(g.total)])),
    })
  }
  const bytes = await pdf.save()
  return { bytes, pageCount: pdf.pageCount, fileName: reportFileName('register', ctx.today, 'pdf'), mime: REPORT_PDF_MIME }
}
