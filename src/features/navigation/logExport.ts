/**
 * The navigation log as CSV (one row per entry) and as a PDF with every entry's working steps. Built with
 * the app's CSV writer and PDF builder (loaded lazily: the PDF code and fonts stay out of every other
 * chunk) and saved through the files helpers (Android: Documents/SeafarerAssistant/Exports; web: a download).
 */
import type { TFunction } from 'i18next'

import { type SavedExport, saveExportFile } from '@/data/platform/files'
import type { NavLogEntry } from '@/domain/types'
import { CSV_MIME, type CsvValue, toCsvBytes } from '@/lib/csv'

import type { Astro } from './astro'
import { entryFacts, entryResult, entryTitle, kindLabel, type BodyNameFn } from './logSummary'
import { presentStep } from './working'

export interface LogExportContext {
  astro: Astro
  t: TFunction
  bodyName: BodyNameFn
  /** Today as YYYYMMDD for the file name. */
  stamp: string
  /** "14 Dec 2026", for the PDF footer. */
  generatedOn: string
}

export function logCsvRows(entries: readonly NavLogEntry[], ctx: LogExportContext): CsvValue[][] {
  const { t, astro, bodyName } = ctx
  const head = [
    t('navigation:export.colType'),
    t('navigation:export.colTime'),
    t('navigation:export.colLat'),
    t('navigation:export.colLon'),
    t('navigation:export.colBody'),
    t('navigation:export.colResult'),
    t('navigation:export.colDetails'),
    t('navigation:export.colWarnings'),
  ]
  const rows: CsvValue[][] = [head]
  for (const e of entries) {
    const details = entryFacts(e, astro, t, bodyName)
      .filter((f) => !['time', 'position', 'body'].includes(f.id))
      .map((f) => `${f.label}: ${f.value}`)
      .join('; ')
    rows.push([
      kindLabel(e.kind, t),
      // Files keep the ISO date (DESIGN.md: ISO is for files and storage); the screen shows 21 Jun 2026.
      astro.formatUtcIso(new Date(e.observedAt)),
      e.lat === null ? '' : astro.formatLat(e.lat),
      e.lon === null ? '' : astro.formatLon(e.lon),
      e.body ? bodyName(e.body) : '',
      entryResult(e, astro, t),
      details,
      e.warnings.join(' '),
    ])
  }
  return rows
}

export async function exportLogCsv(entries: readonly NavLogEntry[], ctx: LogExportContext, save = saveExportFile): Promise<SavedExport> {
  const bytes = toCsvBytes(logCsvRows(entries, ctx))
  return save(`seafarer-assistant-navigation-log-${ctx.stamp}.csv`, bytes, CSV_MIME)
}

/** Glyphs the PDF font may lack, written the way a navigator would on paper. */
const PDF_SUBSTITUTES: Record<string, string> = { '′': "'", '″': '"', '−': '-', '√': 'sqrt ', '≡': '=', '₀': '0', '₁': '1', '₂': '2', Δ: 'delta ', '≈': '~' }

export function pdfText(text: string): string {
  let out = ''
  for (const ch of text) out += PDF_SUBSTITUTES[ch] ?? ch
  return out
}

export async function buildLogPdf(entries: readonly NavLogEntry[], ctx: LogExportContext): Promise<Uint8Array<ArrayBuffer>> {
  const { createPdf } = await import('@/lib/pdf')
  const { t, astro, bodyName } = ctx
  const title = t('navigation:export.pdfTitle')
  const pdf = await createPdf({ title, generatedOn: ctx.generatedOn })
  pdf.heading(title, 1)
  pdf.text(t('common:disclaimer.crossCheck'), { tone: 'muted' })
  pdf.text(t('navigation:export.pdfCount', { count: entries.length }), { tone: 'muted' })
  if (entries.length === 0) pdf.text(t('navigation:log.emptyBody'))
  for (const e of entries) {
    pdf.spacer(6)
    pdf.heading(pdfText(`${entryTitle(e, t, bodyName)}, ${astro.formatUtc(new Date(e.observedAt))}`), 2)
    pdf.keyValues(entryFacts(e, astro, t, bodyName).map((f) => [pdfText(f.label), pdfText(f.value)] as const), { columns: 1, labelFraction: 0.32 })
    for (const w of e.warnings) pdf.text(pdfText(w), { tone: 'muted' })
    if (e.steps.length) {
      pdf.table({
        size: 8,
        zebra: false,
        columns: [
          { header: t('navigation:working.step'), width: 3 },
          { header: t('navigation:working.value'), width: 2, align: 'right' },
        ],
        rows: e.steps.map(presentStep).map((s) => [pdfText(s.label), pdfText(s.value)]),
      })
    }
    if (e.notes) pdf.text(pdfText(e.notes))
  }
  return pdf.save()
}

export async function exportLogPdf(entries: readonly NavLogEntry[], ctx: LogExportContext, save = saveExportFile): Promise<SavedExport> {
  const bytes = await buildLogPdf(entries, ctx)
  return save(`seafarer-assistant-navigation-log-${ctx.stamp}.pdf`, bytes, 'application/pdf')
}

