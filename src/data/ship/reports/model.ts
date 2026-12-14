/**
 * Ship reports (Phase 3 brief §6.2/§6.3, lead interpretation 7): shared context and helpers.
 * The generators are pure (no clock, no database, no locale read inside) and lazy-load the PDF
 * builder, so screens import them with `await import('@/data/ship/reports')`.
 */
import { maskSensitive } from '@/lib/format'

/** Minimal translate function (wrap i18next: `(key, o) => i18n.t(key, o ?? {})`). */
export type Translate = (key: string, options?: Record<string, unknown>) => string

export interface ReportContext {
  t: Translate
  /** Ship's date the report is made (and "today" for statuses). */
  today: string
  /** `02 Jan 2027`-style formatter (`formatYmd` from `@/lib/dates` with the UI locale). */
  formatDate: (ymd: string) => string
  ship: { name: string; imo: string | null }
  /**
   * Print serial and certificate numbers as "•••• 1234". Default false: ship serials and certificate
   * numbers are not personal data and inspectors need them in full (owner may change; see the contract).
   */
  maskNumbers?: boolean
  /** Clock for the PDF creation date (tests). */
  now?: () => Date
}

export interface ReportResult {
  bytes: Uint8Array<ArrayBuffer>
  /** Pages of a PDF; null for CSV. */
  pageCount: number | null
  fileName: string
  mime: string
}

export const REPORT_PDF_MIME = 'application/pdf'
export const REPORT_CSV_MIME = 'text/csv;charset=utf-8'

/** File names carry the report and the date only, never a ship name or a number. */
export function reportFileName(kind: 'expiring' | 'register' | 'certificates' | 'checklists', today: string, format: 'pdf' | 'csv', days?: number): string {
  const base =
    kind === 'expiring' ? `Ship-expiring-${String(days ?? 0)}-days` : kind === 'register' ? 'LSA-FFA-register' : kind === 'certificates' ? 'Ship-certificates' : 'Checklist-records'
  return `${base}_${today}.${format}`
}

/** A date cell: formatted for the reader, "–" when unknown. */
export function dateCell(ymd: string | null | undefined, ctx: Pick<ReportContext, 'formatDate'>): string {
  if (!ymd) return '–'
  return ctx.formatDate(ymd) || ymd
}

export function textCell(value: string | null | undefined): string {
  const v = value?.trim()
  return v ? v : '–'
}

export function numberCell(value: string | null | undefined, ctx: Pick<ReportContext, 'maskNumbers'>): string {
  const v = value?.trim()
  if (!v) return '–'
  return ctx.maskNumbers ? maskSensitive(v) : v
}

/** Text the PDF fonts may lack, spelled out (CO₂ → CO2). */
export function pdfSafe(text: string): string {
  return text.replace(/₂/g, '2')
}
