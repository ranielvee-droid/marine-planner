/**
 * The month on one A4 landscape page per ship: who and which ship, a line of rest for every day on a half-hour
 * grid, the figures an inspector asks for, remarks and lines to sign. Our own layout, with the fields the usual
 * IMO/ILO record carries (docs/rest-hours.md).
 */
import { formatTimeOfDay } from '@/domain/jobOrders'
import { DAY_MIN, REST_LIMITS } from '@/domain/restHours'
import { type PdfBuilder, createPdf } from '@/lib/pdf'

import { type ExportRow, decimalHours } from '../model'
import type { RestExportContext, RestRecordFile, RestRecordPage } from './record'

const DATE_W = 48
const GRID_W = 384
const FIGURE_W = 44
const ROW_H = 11.2
const SIZE = 7.5

export async function restRecordPdf(record: RestRecordFile, ctx: RestExportContext): Promise<{ bytes: Uint8Array<ArrayBuffer>; pageCount: number }> {
  const { t } = ctx
  const pdf = await createPdf({
    title: `${t('rest:record.title')}, ${ctx.monthName}`,
    generatedOn: ctx.madeOn,
    landscape: true,
    fontSize: 9,
    margins: { top: 26, right: 32, bottom: 36, left: 32 },
    footer: (page, count) => ({ left: t('rest:record.footer', { date: ctx.madeOn }), right: t('rest:record.page', { page, count }) }),
    now: ctx.now,
  })
  record.pages.forEach((page, i) => {
    if (i > 0) pdf.newPage()
    drawPage(pdf, record, page, ctx)
  })
  return { bytes: await pdf.save(), pageCount: pdf.pageCount }
}

function drawPage(pdf: PdfBuilder, record: RestRecordFile, page: RestRecordPage, ctx: RestExportContext): void {
  const { t } = ctx
  const left = pdf.margins.left
  const width = pdf.contentWidth

  pdf.textAt(t('rest:record.title'), left, pdf.cursor - 14, { size: 15, bold: true })
  pdf.textAt(ctx.monthName, left, pdf.cursor - 14, { size: 13, bold: true, align: 'right', width })
  pdf.spacer(26)

  const watch = page.watchkeeper === null ? '' : t(page.watchkeeper ? 'rest:record.yes' : 'rest:record.no')
  const facts: [string, string][] = [
    [t('rest:record.ship'), page.ship],
    [t('rest:record.imo'), page.imo],
    [t('rest:record.flag'), page.flag],
    [t('rest:record.name'), record.seafarer],
    [t('rest:record.rank'), page.rank],
    [t('rest:record.watchkeeper'), watch],
  ]
  facts.forEach(([label, value], i) => {
    const column = width / 3
    const x = left + (i % 3) * column
    const y = pdf.cursor - 9 - Math.floor(i / 3) * 14
    const labelWidth = pdf.measure(label, 8.5)
    pdf.textAt(label, x, y, { size: 8.5, tone: 'muted' })
    pdf.textAt(value || '–', x + labelWidth + 6, y, { size: 9.5, bold: true, width: column - labelWidth - 14 })
  })
  pdf.spacer(34)

  drawTable(pdf, page.rows, ctx)

  pdf.spacer(6)
  const note = (text: string): void => {
    for (const line of pdf.wrap(text, width, 7)) {
      pdf.textAt(line, left, pdf.cursor - 7, { size: 7, tone: 'muted' })
      pdf.spacer(9)
    }
  }
  note(t('rest:record.legend'))
  note(t('rest:record.limits'))
  drawSignatures(pdf, ctx)
}

function drawTable(pdf: PdfBuilder, rows: readonly ExportRow[], ctx: RestExportContext): void {
  const { t } = ctx
  const left = pdf.margins.left
  const width = pdf.contentWidth
  const grid = left + DATE_W
  const figures = grid + GRID_W
  const remarks = figures + 3 * FIGURE_W
  const remarksW = left + width - remarks
  const top = pdf.cursor
  const headerH = 31

  pdf.boxAt(left, top - headerH, width, headerH, 'shade')
  pdf.textAt(t('rest:record.date'), left + 3, top - headerH + 5, { size: SIZE, bold: true })
  for (let hour = 0; hour < 24; hour++) pdf.textAt(String(hour).padStart(2, '0'), grid + (hour / 24) * GRID_W + 1.5, top - headerH + 5, { size: SIZE, bold: true })
  const heads = [t('rest:record.rest'), t('rest:record.any24'), t('rest:record.any7')]
  heads.forEach((head, i) => {
    const lines = pdf.wrap(head, FIGURE_W - 5, 6.8, true).slice(0, 3)
    lines.forEach((line, n) => pdf.textAt(line, figures + i * FIGURE_W + 2, top - headerH + 5 + (lines.length - 1 - n) * 8, { size: 6.8, bold: true, align: 'right', width: FIGURE_W - 5 }))
  })
  pdf.textAt(t('rest:record.remarks'), remarks + 5, top - headerH + 5, { size: SIZE, bold: true })

  const body = top - headerH
  rows.forEach((row, i) => drawRow(pdf, row, body - (i + 1) * ROW_H, { left, grid, figures, remarks, remarksW }, ctx))
  const bottom = body - rows.length * ROW_H
  // Hour lines through the grid, and the frame of each column.
  for (let hour = 0; hour <= 24; hour++) {
    const x = grid + (hour / 24) * GRID_W
    pdf.lineAt(x, hour % 4 === 0 ? top : body, x, bottom, { thickness: hour % 4 === 0 ? 0.8 : 0.3 })
  }
  for (const x of [left, figures + FIGURE_W, figures + 2 * FIGURE_W, remarks, left + width]) pdf.lineAt(x, top, x, bottom)
  for (let i = 0; i <= rows.length; i++) pdf.lineAt(left, body - i * ROW_H, left + width, body - i * ROW_H)
  pdf.lineAt(left, top, left + width, top)
  pdf.spacer(top - bottom)
}

function drawRow(pdf: PdfBuilder, row: ExportRow, y: number, at: { left: number; grid: number; figures: number; remarks: number; remarksW: number }, ctx: RestExportContext): void {
  const { t } = ctx
  const base = y + 3
  pdf.textAt(ctx.dayLabel(row.day), at.left + 3, base, { size: SIZE })
  if (row.kind !== 'recorded') {
    if (row.kind !== 'open') pdf.textAt(t(row.kind === 'skipped' ? 'rest:record.skipped' : 'rest:record.notRecorded'), at.remarks + 5, base, { size: SIZE, tone: 'muted', width: at.remarksW - 8 })
    return
  }
  const x = (minute: number): number => at.grid + (Math.min(minute, DAY_MIN) / DAY_MIN) * GRID_W
  for (const rest of row.rests) if (rest.startMin < DAY_MIN) pdf.boxAt(x(rest.startMin), y + ROW_H / 2 - 1.6, x(rest.endMin) - x(rest.startMin), 3.2)
  const figure = (minutes: number | null, limit: number | null, column: number): void => {
    if (minutes === null) return
    pdf.textAt(`${decimalHours(minutes)}${limit !== null && minutes < limit ? ' *' : ''}`, at.figures + column * FIGURE_W + 2, base, { size: SIZE, align: 'right', width: FIGURE_W - 6, bold: limit !== null && minutes < limit })
  }
  figure(row.rest, null, 0)
  figure(row.least24, REST_LIMITS.day, 1)
  figure(row.least7, REST_LIMITS.week, 2)
  pdf.textAt(remarkOf(row, ctx), at.remarks + 5, base, { size: SIZE, width: at.remarksW - 8 })
}

/** What the figures cannot show, then the seafarer's own words. */
function remarkOf(row: ExportRow, { t, hours }: RestExportContext): string {
  const parts: string[] = []
  if (row.breaches.length > 0) parts.push(t('rest:record.below', { rules: row.breaches.map((b) => t(`rest:record.belowRule.${b}`)).join(', ') }))
  if (row.length !== DAY_MIN) {
    const late = row.work.filter((w) => w.endMin > DAY_MIN).map((w) => t('rest:record.after24', { time: formatTimeOfDay(w.endMin) }))
    parts.push([t('rest:record.long', { hours: hours(row.length) }), ...late].join(', '))
  }
  if (!row.confirmed) parts.push(t('rest:record.unconfirmed'))
  if (row.incomplete && row.breaches.length === 0) parts.push(t('rest:record.daysMissing'))
  if (row.comment) parts.push(row.comment)
  return parts.join('. ')
}

function drawSignatures(pdf: PdfBuilder, { t }: RestExportContext): void {
  const left = pdf.margins.left
  const width = pdf.contentWidth
  pdf.spacer(4)
  pdf.textAt(t('rest:record.sign'), left, pdf.cursor - 7, { size: 7.5 })
  pdf.spacer(30)
  const lines = [
    { x: 0, w: 0.3, label: t('rest:record.signSeafarer') },
    { x: 0.32, w: 0.13, label: t('rest:record.signDate') },
    { x: 0.49, w: 0.36, label: t('rest:record.signMaster') },
    { x: 0.87, w: 0.13, label: t('rest:record.signDate') },
  ]
  for (const l of lines) {
    pdf.lineAt(left + l.x * width, pdf.cursor, left + (l.x + l.w) * width, pdf.cursor, { strong: true, thickness: 0.6 })
    pdf.textAt(l.label, left + l.x * width, pdf.cursor - 8, { size: 7, tone: 'muted', width: l.w * width })
  }
}
