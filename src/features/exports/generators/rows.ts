/**
 * Rows shared by the register PDF and the CSV, and the CV's certificate list. Pure; no PDF code,
 * so the CSV generator stays small.
 */
import { certificateTypeLabel } from '@/domain/certificatePresets'
import { certificateStatus } from '@/domain/expiry'
import { CERTIFICATE_CATEGORIES, type Certificate } from '@/domain/types'
import { maskSensitive } from '@/lib/format'

import type { ExportContext, RegisterFilter, RegisterOptions } from '../model'

export interface RegisterRow {
  certificate: Certificate
  category: string
  type: string
  title: string
  number: string
  issuingAuthority: string
  place: string
  /** ISO `YYYY-MM-DD` or ''. */
  issued: string
  /** ISO, or '' for "No expiry" / no date. */
  expires: string
  noExpiry: boolean
  status: string
  original: string
  notes: string
  superseded: boolean
}

/** "•••• 000A" when masking, else the number as stored. */
export function documentNumber(number: string, mask: boolean): string {
  const trimmed = number.trim()
  if (!mask || trimmed === '') return trimmed
  return maskSensitive(trimmed, 4)
}

const CATEGORY_ORDER = new Map<string, number>(CERTIFICATE_CATEGORIES.map((c, i) => [c, i]))

/**
 * Category order (identity, competency, courses, medical, company, other), keeping the input order
 * inside a category (the repository lists the soonest expiry first); superseded versions after the
 * current ones.
 */
export function sortForExport<C extends Pick<Certificate, 'category' | 'supersededById'>>(certs: readonly C[]): C[] {
  return certs
    .map((c, i) => ({ c, i }))
    .sort((a, b) => {
      const cat = (CATEGORY_ORDER.get(a.c.category) ?? 99) - (CATEGORY_ORDER.get(b.c.category) ?? 99)
      if (cat !== 0) return cat
      const sup = Number(Boolean(a.c.supersededById)) - Number(Boolean(b.c.supersededById))
      return sup !== 0 ? sup : a.i - b.i
    })
    .map(({ c }) => c)
}

/** The status as words (never colour only): "Valid", "Expired, in renewal", "Superseded". */
export function statusWord(cert: Certificate, ctx: Pick<ExportContext, 't' | 'today' | 'alerts'>): string {
  const { t } = ctx
  if (cert.supersededById) return t('exports:status.superseded')
  const s = certificateStatus(cert, ctx.today, ctx.alerts)
  const word = s.reason === 'missing_date' || s.reason === 'invalid_date' ? t('exports:status.noDate') : t(`certificates:status.${s.status}`)
  return cert.workflow === 'none' ? word : t('exports:status.withWorkflow', { status: word, workflow: t(`exports:workflowInline.${cert.workflow}`) })
}

/** "Officer in charge of a navigational watch (II/1)", or whichever of the two is set. */
export function titleWithGrade(title: string | null | undefined, grade: string | null | undefined): string {
  const name = title?.trim() ?? ''
  const extra = grade?.trim() ?? ''
  if (name && extra) return `${name} (${extra})`
  return name || extra
}

/** Whether a current record passes a register filter. */
export function passesFilter(cert: Certificate, filter: RegisterFilter, ctx: Pick<ExportContext, 'today' | 'alerts'>): boolean {
  if (filter === 'all') return true
  const s = certificateStatus(cert, ctx.today, ctx.alerts)
  if (filter === 'valid') return s.status === 'valid' || s.status === 'expiring_soon' || s.reason === 'no_expiry'
  return s.status === 'expiring_soon' || s.status === 'expired'
}

/** CV: current records that are valid today (not expired; "No expiry" and undated ones kept). */
export function cvCertificates(certs: readonly Certificate[], ctx: Pick<ExportContext, 'today' | 'alerts'>): Certificate[] {
  return sortForExport(certs.filter((c) => !c.supersededById && certificateStatus(c, ctx.today, ctx.alerts).status !== 'expired'))
}

function originalWord(cert: Certificate, t: ExportContext['t']): string {
  const word = t(`certificates:originalLocation.${cert.originalLocation}`)
  const note = cert.originalLocationNote?.trim()
  return cert.originalLocation === 'other' && note ? `${word}: ${note}` : word
}

/** The register's rows for the chosen options, sorted for reading. */
export function registerRows(certs: readonly Certificate[], options: RegisterOptions, ctx: Pick<ExportContext, 't' | 'today' | 'alerts'>): RegisterRow[] {
  const { t } = ctx
  const withHistory = options.includeSuperseded && options.filter === 'all'
  const chosen = certs.filter((c) => (c.supersededById ? withHistory : passesFilter(c, options.filter, ctx)))
  return sortForExport(chosen).map((c) => ({
    certificate: c,
    category: t(`certificates:categories.${c.category}`),
    type: certificateTypeLabel(c, (key) => t(key)),
    // "Title (grade)", as the CV writes "Type (grade)": no " · " joiner (craft rule D2).
    title: titleWithGrade(c.title, c.grade),
    number: documentNumber(c.number, options.maskNumbers),
    issuingAuthority: (c.issuingAuthority ?? c.trainingCentre ?? '').trim(),
    place: (c.placeOfIssue ?? '').trim(),
    issued: c.issueDate ?? '',
    expires: c.noExpiry ? '' : (c.expiryDate ?? ''),
    noExpiry: c.noExpiry,
    status: statusWord(c, ctx),
    original: originalWord(c, t),
    notes: (c.notes ?? '').trim(),
    superseded: Boolean(c.supersededById),
  }))
}
