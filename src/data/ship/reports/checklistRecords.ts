/** Checklist records as PDF: one record per page, with its lines, results, notes and defects. */
import type { ChecklistRecordWithItems } from '@/data/repositories/checklists'
import { groupBySection } from '@/domain/checklistRun'
import type { LsaItem } from '@/domain/types'
import { typeLabel } from './labels'
import { REPORT_PDF_MIME, type ReportContext, type ReportResult, dateCell, reportFileName, textCell } from './model'
import { safeRows, startPdf } from './pdfShared'

const col = (ctx: ReportContext, k: string): string => ctx.t(`shipregister:reports.columns.${k}`)

function offsetLabel(minutes: number): string {
  const sign = minutes < 0 ? '-' : '+'
  const abs = Math.abs(minutes)
  const h = String(Math.floor(abs / 60)).padStart(2, '0')
  const m = abs % 60
  return `UTC${sign}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`
}

/**
 * `records` newest or oldest first as the caller wants; `items` (optional) names the equipment a
 * defect is about. Throws nothing for an empty list: the PDF says no record was chosen.
 */
export async function generateChecklistRecordsPdf(records: readonly ChecklistRecordWithItems[], ctx: ReportContext, items: readonly LsaItem[] = []): Promise<ReportResult> {
  const pdf = await startPdf(ctx, ctx.t('shipregister:reports.record.title'))
  const equipment = new Map(items.map((i) => [i.id, i]))
  if (records.length === 0) pdf.text(ctx.t('shipregister:reports.noRecords'))
  records.forEach(({ record, items: lines, defects }, index) => {
    if (index > 0) pdf.newPage()
    pdf.heading(record.templateTitle, 2)
    const when = record.performedTime
      ? ctx.t('shipregister:reports.recordWhen', { date: dateCell(record.performedDate, ctx), time: `${record.performedTime} ${offsetLabel(record.zoneOffsetMinutes)}` })
      : dateCell(record.performedDate, ctx)
    pdf.keyValues(
      [
        [ctx.t('shipregister:reports.fields.checklist'), record.templateTitle],
        [ctx.t('shipregister:reports.fields.frequency'), ctx.t(`shipregister:checklists.frequency.${record.frequency}`)],
        [ctx.t('shipregister:reports.fields.date'), when],
        [ctx.t('shipregister:reports.fields.by'), record.performedBy],
        [ctx.t('shipregister:reports.fields.notes'), record.notes ?? ''],
      ],
      { columns: 2 },
    )
    pdf.heading(ctx.t('shipregister:reports.record.items'), 3)
    const columns = [
      { header: col(ctx, 'index'), width: 0.5, align: 'right' as const },
      { header: col(ctx, 'item'), width: 5 },
      { header: col(ctx, 'result'), width: 1 },
      { header: col(ctx, 'note'), width: 2.6 },
    ]
    for (const group of groupBySection(lines)) {
      if (group.section) pdf.text(group.section, { bold: true, after: 2 })
      pdf.table({
        columns,
        rows: safeRows(group.lines.map(({ index: n, line }) => [String(n + 1), line.text, ctx.t(`shipregister:checklists.results.${line.result}`), textCell(line.note)])),
      })
    }
    pdf.heading(ctx.t('shipregister:reports.record.defects'), 3)
    if (defects.length === 0) pdf.text(ctx.t('shipregister:reports.record.noDefects'))
    else {
      pdf.table({
        columns: [
          { header: col(ctx, 'opened'), width: 1.1 },
          { header: col(ctx, 'description'), width: 3.4 },
          { header: col(ctx, 'equipment'), width: 1.6 },
          { header: col(ctx, 'closed'), width: 1.1 },
          { header: col(ctx, 'closingNote'), width: 2.4 },
        ],
        rows: safeRows(
          defects.map((d) => {
            const item = d.lsaItemId ? equipment.get(d.lsaItemId) : undefined
            return [
              dateCell(d.openedDate, ctx),
              d.description,
              item ? `${typeLabel(item, ctx.t)}${item.location ? `, ${item.location}` : ''}` : '–',
              d.closedDate ? dateCell(d.closedDate, ctx) : ctx.t('shipregister:reports.open'),
              textCell(d.closingNote),
            ]
          }),
        ),
      })
    }
  })
  const bytes = await pdf.save()
  return { bytes, pageCount: pdf.pageCount, fileName: reportFileName('checklists', ctx.today, 'pdf'), mime: REPORT_PDF_MIME }
}
