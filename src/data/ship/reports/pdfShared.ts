/** PDF pieces every ship report shares: the header (ship, IMO, date) and the translated footer. */
import type { PdfBuilder } from '@/lib/pdf'
import { type ReportContext, pdfSafe } from './model'

export async function startPdf(ctx: ReportContext, title: string, options: { landscape?: boolean } = {}): Promise<PdfBuilder> {
  const { createPdf } = await import('@/lib/pdf')
  const generatedOn = ctx.formatDate(ctx.today) || ctx.today
  const pdf = await createPdf({
    title: pdfSafe(title),
    generatedOn,
    landscape: options.landscape,
    now: ctx.now,
    footer: (page, count) => ({ left: ctx.t('shipregister:reports.footer', { date: generatedOn }), right: ctx.t('shipregister:reports.page', { page, count }) }),
  })
  pdf.heading(pdfSafe(title), 1)
  const imo = ctx.ship.imo?.trim()
  pdf.text(pdfSafe(imo ? ctx.t('shipregister:reports.shipLine', { name: ctx.ship.name, imo }) : ctx.t('shipregister:reports.shipLineNoImo', { name: ctx.ship.name })), { bold: true, after: 2 })
  pdf.text(ctx.t('shipregister:reports.generated', { date: generatedOn }), { tone: 'muted' })
  return pdf
}

/** Cleans every cell for the PDF fonts. */
export function safeRows(rows: readonly (readonly string[])[]): string[][] {
  return rows.map((r) => r.map(pdfSafe))
}
