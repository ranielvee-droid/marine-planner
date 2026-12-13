/** Small helpers shared by the two PDF generators (translated footer, date cells). */
import type { ExportContext } from '../model'

/** Translated footer; on every page but the last it says the document continues. */
export function pdfFooter(ctx: ExportContext, generatedOn: string): (page: number, count: number) => { left: string; right: string } {
  return (page, count) => ({
    left: ctx.t('exports:pdf.footer', { date: generatedOn }),
    right: page < count ? ctx.t('exports:pdf.pageContinued', { page, count }) : ctx.t('exports:pdf.page', { page, count }),
  })
}

/** A date cell: formatted for the reader, "–" when unknown. */
export function dateCell(ymd: string | null | undefined, ctx: ExportContext): string {
  if (!ymd) return '–'
  return ctx.formatDate(ymd) || ymd
}

export function textCell(value: string | null | undefined): string {
  const v = value?.trim()
  return v ? v : '–'
}

/** The local date the file was made, as the reader writes dates. */
export function generatedOn(ctx: ExportContext): string {
  return ctx.formatDate(ctx.today) || ctx.today
}
