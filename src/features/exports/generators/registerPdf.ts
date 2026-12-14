/**
 * The certificate register as an A4 landscape PDF table for the manning agency: who it belongs
 * to, when it was made and what it shows, then one row per document. The table header repeats on
 * every page and every page is numbered ("Page n of m").
 */
import { createPdf } from '@/lib/pdf'

import type { ExportContext, ExportData, ExportResult, RegisterOptions } from '../model'
import { dateCell, generatedOn, pdfFooter, textCell } from './pdfShared'
import { registerRows } from './rows'

export async function generateRegisterPdf(data: Pick<ExportData, 'person' | 'certificates'>, options: RegisterOptions, ctx: ExportContext): Promise<ExportResult> {
  const { t } = ctx
  const date = generatedOn(ctx)
  const title = t('exports:register.title')
  const pdf = await createPdf({
    title,
    generatedOn: date,
    landscape: true,
    fontSize: 9,
    margins: { top: 36, right: 36, bottom: 44, left: 36 },
    footer: pdfFooter(ctx, date),
    now: ctx.now,
  })
  const rows = registerRows(data.certificates, options, ctx)
  await ctx.yieldToUi?.()

  pdf.heading(title, 1)
  const shown = t(`exports:filters.${options.filter}`)
  // Comma prose and a separate count, never joined with " · " (craft rule D2).
  const history = options.includeSuperseded && options.filter === 'all' ? `, ${t('exports:register.withHistory')}` : ''
  pdf.keyValues(
    [
      [t('exports:register.name'), textCell(data.person.fullName)],
      [t('exports:register.generated'), date],
      [t('exports:register.rank'), textCell(data.person.rank)],
      [t('exports:register.shown'), `${shown}${history}`],
      [t('exports:register.documents'), ctx.formatNumber(rows.length)],
    ],
    { columns: 2, labelFraction: 0.26 },
  )
  if (options.maskNumbers) pdf.text(t('exports:register.maskedNote'), { tone: 'muted', size: 8 })

  if (rows.length === 0) {
    pdf.text(t('exports:register.empty'))
  } else {
    pdf.table({
      size: 8,
      columns: [
        { header: t('exports:columns.type'), width: 2.1 },
        { header: t('exports:columns.title'), width: 2.2 },
        { header: t('exports:columns.number'), width: 1.7 },
        { header: t('exports:columns.issuingAuthority'), width: 2.2 },
        { header: t('exports:columns.place'), width: 1.3 },
        { header: t('exports:columns.issued'), width: 1.25 },
        { header: t('exports:columns.expires'), width: 1.25 },
        { header: t('exports:columns.status'), width: 1.9 },
        { header: t('exports:columns.original'), width: 1.3 },
        { header: t('exports:columns.notes'), width: 2.1 },
      ],
      rows: rows.map((r) => [
        r.type,
        textCell(r.title),
        textCell(r.number),
        textCell(r.issuingAuthority),
        textCell(r.place),
        dateCell(r.issued, ctx),
        r.noExpiry ? t('exports:status.noExpiry') : dateCell(r.expires, ctx),
        r.status,
        r.original,
        r.notes,
      ]),
    })
  }
  await ctx.yieldToUi?.()
  const bytes = await pdf.save()
  return { bytes, pageCount: pdf.pageCount }
}
