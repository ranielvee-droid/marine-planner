/**
 * Exports (Phase 2): the seafarer's CV (PDF), the certificate register (PDF table) and the register
 * as CSV. This module is light (no PDF code): the screen, the Me hub card and the generators share
 * it. The generators live in ./generators and are imported lazily.
 */
import type { i18n as I18n } from 'i18next'

import type { AlertSettings } from '@/domain/expiry'
import type { SeaServiceRecord, SeaServiceSettings } from '@/domain/seaService'
import type { Certificate, NextOfKin, PersonProfile, Ymd } from '@/domain/types'

export const EXPORT_KINDS = ['cv', 'registerPdf', 'registerCsv'] as const
export type ExportKind = (typeof EXPORT_KINDS)[number]

export function isExportKind(value: unknown): value is ExportKind {
  return typeof value === 'string' && (EXPORT_KINDS as readonly string[]).includes(value)
}

/** Register filters: every current document, valid ones only (not expired), or the ones needing action. */
export const REGISTER_FILTERS = ['all', 'valid', 'attention'] as const
export type RegisterFilter = (typeof REGISTER_FILTERS)[number]

export interface CvOptions {
  /** Print document numbers as "•••• 1234". */
  maskNumbers: boolean
  includePhoto: boolean
  includeNextOfKin: boolean
}

export interface RegisterOptions {
  maskNumbers: boolean
  filter: RegisterFilter
  /** Add renewed (superseded) versions, marked "Superseded". Only with the "all" filter. */
  includeSuperseded: boolean
}

export interface ExportOptionsByKind {
  cv: CvOptions
  registerPdf: RegisterOptions
  registerCsv: RegisterOptions
}

/** Everything off by default (brief): numbers in full, no photo, no next of kin, all documents. */
export const DEFAULT_OPTIONS: ExportOptionsByKind = {
  cv: { maskNumbers: false, includePhoto: false, includeNextOfKin: false },
  registerPdf: { maskNumbers: false, filter: 'all', includeSuperseded: false },
  registerCsv: { maskNumbers: false, filter: 'all', includeSuperseded: false },
}

export const PDF_MIME_TYPE = 'application/pdf'
export const CSV_MIME_TYPE = 'text/csv;charset=utf-8'

export function exportFormat(kind: ExportKind): 'pdf' | 'csv' {
  return kind === 'registerCsv' ? 'csv' : 'pdf'
}

export function exportMime(kind: ExportKind): string {
  return exportFormat(kind) === 'csv' ? CSV_MIME_TYPE : PDF_MIME_TYPE
}

/**
 * File names carry the document type and the date only, never a name or a number:
 * `CV_2026-12-13.pdf`, `Certificate-register_2026-12-13.pdf`, `Certificate-register_2026-12-13.csv`.
 */
export function exportFileName(kind: ExportKind, today: Ymd): string {
  const base = kind === 'cv' ? 'CV' : 'Certificate-register'
  return `${base}_${today}.${exportFormat(kind)}`
}

/** Minimal translate function the generators need. Wrap i18next's `t` with `toTranslate`. */
export type Translate = (key: string, options?: Record<string, unknown>) => string

/** Adapts an i18next instance's heavily overloaded `t` to `Translate` (keys carry their namespace). */
export function toTranslate(i18n: Pick<I18n, 't'>): Translate {
  return (key, options) => i18n.t(key, options ?? {})
}

/** What the generators are given besides the data. Pure: no clock or locale is read inside. */
export interface ExportContext {
  t: Translate
  /** Ship-date formatter for the reader, e.g. `formatYmd(ymd, language)` → "13 Dec 2026". */
  formatDate: (ymd: Ymd) => string
  /** Number formatter for the reader (GRT / kW). */
  formatNumber: (value: number) => string
  /** Clock for the PDF creation date. */
  now: () => Date
  /** Ship's date today: statuses and running contracts are computed against it. */
  today: Ymd
  alerts: AlertSettings
  /** Gives the UI a frame between heavy steps (default: none, for tests). */
  yieldToUi?: () => Promise<void>
}

/** Profile fields an export may print. Bank details are not part of the export data at all. */
/** What the CV prints from the profile: personal and contact details and the particulars line (crew ID, height, weight, sizes). */
export type ExportProfile = Pick<
  PersonProfile,
  'dateOfBirth' | 'placeOfBirth' | 'nationality' | 'address' | 'mobile' | 'email' | 'crewId' | 'heightCm' | 'weightKg' | 'coverallSize' | 'boilersuitSize' | 'shoeSize'
>

export type ExportNextOfKin = Pick<NextOfKin, 'name' | 'relationship' | 'address' | 'phone' | 'phoneAlt' | 'email'>

/**
 * The data an export is made from. Deliberately has no field for bank or allotment details: they
 * cannot reach a file even by mistake.
 */
export interface ExportData {
  person: { fullName: string; rank: string }
  profile: ExportProfile | null
  /** Primary first. */
  nextOfKin: readonly ExportNextOfKin[]
  /** Current and superseded records (generators filter). */
  certificates: readonly Certificate[]
  /** Contracts and manual entries merged (`mergeSeaService`). */
  seaService: readonly SeaServiceRecord[]
  seaServiceSettings: SeaServiceSettings
  /** JPEG or PNG bytes; only loaded when the photo is asked for. */
  photo: Uint8Array | null
}

export interface ExportResult {
  bytes: Uint8Array<ArrayBuffer>
  /** PDF only. */
  pageCount: number | null
  /** CV only: 'fits' at full size, 'shrunk' to fit one page, 'continued' onto more pages. */
  fit?: 'fits' | 'shrunk' | 'continued'
  /** CV only: the photo was asked for but could not be placed (missing or not JPEG/PNG). */
  photoSkipped?: boolean
}

/** A frame for the browser to paint (progress) between heavy steps. */
export function nextFrame(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

/** "52 KB", "1.4 MB" for the result line (binary units, the reader's digits). */
export function formatFileSize(bytes: number, language = 'en'): { value: string; unit: 'B' | 'KB' | 'MB' } {
  const format = (n: number, digits: number): string => {
    try {
      return new Intl.NumberFormat(language, { maximumFractionDigits: digits }).format(n)
    } catch {
      return n.toFixed(digits)
    }
  }
  if (bytes < 1024) return { value: format(bytes, 0), unit: 'B' }
  if (bytes < 1024 * 1024) return { value: format(Math.max(1, Math.round(bytes / 1024)), 0), unit: 'KB' }
  return { value: format(bytes / (1024 * 1024), 1), unit: 'MB' }
}
