/**
 * CSV writer (RFC 4180) for register exports.
 *
 * - Fields are quoted when they contain a comma, a double quote, CR or LF; quotes are doubled.
 * - Records end with CRLF.
 * - CSV injection: a text cell starting with `=`, `+`, `-`, `@`, TAB or CR is prefixed with `'`
 *   so spreadsheet apps show it as text instead of running it as a formula. Numbers are written
 *   as numbers (a negative number stays a number).
 * - `toCsvBytes` adds a UTF-8 byte order mark so Excel reads accents (ñ, é) correctly.
 */

export type CsvValue = string | number | boolean | null | undefined

/** Formula starters, also after leading whitespace (" =1" is still a formula in some spreadsheets). */
const FORMULA_START = /^\s*[=+\-@\t\r]/

/** Neutralises spreadsheet formulas in a text cell. */
export function escapeFormula(text: string): string {
  return FORMULA_START.test(text) ? `'${text}` : text
}

/** One field, escaped and quoted as needed. */
export function csvCell(value: CsvValue): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  const text = escapeFormula(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export interface CsvOptions {
  /** Record separator; RFC 4180 says CRLF. */
  eol?: '\r\n' | '\n'
}

/** Rows (the first is usually the header) to CSV text, every record terminated by `eol`. */
export function toCsv(rows: readonly (readonly CsvValue[])[], options: CsvOptions = {}): string {
  const eol = options.eol ?? '\r\n'
  return rows.map((row) => row.map(csvCell).join(',') + eol).join('')
}

export const UTF8_BOM = '﻿'

/** UTF-8 bytes with a BOM (for Excel), ready for `saveExportFile`. */
export function toCsvBytes(rows: readonly (readonly CsvValue[])[], options: CsvOptions & { bom?: boolean } = {}): Uint8Array<ArrayBuffer> {
  const text = (options.bom === false ? '' : UTF8_BOM) + toCsv(rows, options)
  return new TextEncoder().encode(text)
}

export const CSV_MIME = 'text/csv;charset=utf-8'
