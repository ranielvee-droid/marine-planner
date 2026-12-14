/**
 * The seafarer's CV: one A4 page a manning agency can file.
 *
 *   Name (large), rank, personal and contact details              [photo, optional]
 *   Particulars (one line)       crew ID, height, weight, coverall, boilersuit, shoes
 *   Next of kin (one line)       name (relationship), phones, e-mail, address (optional, off by default)
 *   Certificates and documents   columns: type, number, issued, expires, issuing authority
 *   Sea service                  columns: vessel, type, GRT / kW, rank, from – to, duration
 *   Totals by rank               columns: rank, days, duration (same table style as above)
 *
 * One-line facts are comma-separated prose, never joined with " · " (craft rule D2).
 *
 * Only current documents that are valid today are listed (renewed versions and expired ones are
 * left out). Bank details are never printed: they are not part of `ExportData`.
 *
 * Fitting: the CV is laid out at full size; if it runs past one page it is laid out again with
 * smaller type, down to 8 pt body / 7 pt tables. If even that needs a second page, it is laid out
 * at a readable 9 / 8 pt and continues on page 2 (the table header repeats and the footer of page 1
 * says it continues).
 */
import { createPdf, type PdfBuilder } from '@/lib/pdf'
import { seaServiceTotals } from '@/domain/seaService'
import { certificateTypeLabel } from '@/domain/certificatePresets'
import { formatServiceDuration } from '@/features/me/contract'

import type { CvOptions, ExportContext, ExportData, ExportResult } from '../model'
import { dateCell, generatedOn, pdfFooter, textCell } from './pdfShared'
import { cvCertificates, documentNumber } from './rows'

interface Level {
  body: number
  table: number
  name: number
}

/** Type sizes tried in order; the last is the smallest the CV may use. */
export const CV_LEVELS: readonly [Level, ...Level[]] = [
  { body: 10, table: 8.5, name: 20 },
  { body: 9.5, table: 8, name: 19 },
  { body: 9, table: 8, name: 18 },
  { body: 8.5, table: 7.5, name: 17 },
  { body: 8, table: 7, name: 16 },
]
/** Size used when nothing fits on one page: readable on two. */
const CONTINUED_LEVEL = 1

const PHOTO = { width: 86, height: 110, gap: 18 } as const
const MARGINS = { top: 40, right: 42, bottom: 50, left: 42 } as const

function present(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

/**
 * The app's one duration rule (`formatServiceDuration`: years, months of 30.4375 d, days, leading zero
 * units left out), for the rows and the totals alike, so the CV reads like the Sea service screen.
 */
function duration(days: number | null, ctx: ExportContext): string {
  if (days === null) return '–'
  return formatServiceDuration(days, { years: ctx.t('exports:cv.units.years'), months: ctx.t('exports:cv.units.months'), days: ctx.t('exports:cv.units.days') })
}

/** "Crew ID 0000, 172 cm, 70 kg, coverall L, boilersuit L, shoes EU 42"; empty when none is set. */
function particulars(p: ExportData['profile'], ctx: ExportContext): string {
  if (!p) return ''
  const { t } = ctx
  const parts: string[] = []
  if (present(p.crewId)) parts.push(`${t('exports:cv.crewId')} ${p.crewId}`)
  // Height and weight are told apart by their units, so they need no labels: "172 cm, 70 kg".
  if (p.heightCm !== null) parts.push(`${ctx.formatNumber(p.heightCm)} ${t('exports:cv.cm')}`)
  if (p.weightKg !== null) parts.push(`${ctx.formatNumber(p.weightKg)} ${t('exports:cv.kg')}`)
  if (present(p.coverallSize)) parts.push(`${t('exports:cv.coverallInline')} ${p.coverallSize}`)
  if (present(p.boilersuitSize)) parts.push(`${t('exports:cv.boilersuitInline')} ${p.boilersuitSize}`)
  if (present(p.shoeSize)) parts.push(`${t('exports:cv.shoesInline')} ${p.shoeSize}`)
  return parts.join(', ')
}

function tonnage(grt: number | null, kw: number | null, ctx: ExportContext): string {
  if (grt === null && kw === null) return '–'
  return `${grt === null ? '–' : ctx.formatNumber(grt)} / ${kw === null ? '–' : ctx.formatNumber(kw)}`
}

interface Built {
  pdf: PdfBuilder
  photoSkipped: boolean
}

async function build(data: ExportData, options: CvOptions, ctx: ExportContext, level: Level): Promise<Built> {
  const { t } = ctx
  const date = generatedOn(ctx)
  const pdf = await createPdf({ title: t('exports:cv.documentTitle'), generatedOn: date, fontSize: level.body, margins: { ...MARGINS }, footer: pdfFooter(ctx, date), now: ctx.now })

  // Header: name, rank and details, with the photo top right. While the photo is there the right
  // margin is widened so the text column stops short of it.
  let photoSkipped = false
  let photoPlaced = false
  const startRemaining = pdf.remaining
  if (options.includePhoto) {
    if (data.photo) {
      try {
        await pdf.image(data.photo, { width: PHOTO.width, height: PHOTO.height, align: 'right', advance: false, border: true })
        photoPlaced = true
      } catch {
        photoSkipped = true
      }
    } else photoSkipped = true
  }
  if (photoPlaced) pdf.margins.right = MARGINS.right + PHOTO.width + PHOTO.gap
  // No label above the name (DESIGN.md bans eyebrows); "Seafarer's CV" stays as the PDF title metadata.
  pdf.text(present(data.person.fullName) ? data.person.fullName : t('exports:cv.noName'), { size: level.name, bold: true, after: 2 })
  if (present(data.person.rank)) pdf.text(data.person.rank, { size: level.body + 3, tone: 'muted', after: level.body * 0.8 })
  const p = data.profile
  const details: [string, string][] = []
  if (p) {
    if (present(p.dateOfBirth)) details.push([t('exports:cv.dateOfBirth'), dateCell(p.dateOfBirth, ctx)])
    if (present(p.placeOfBirth)) details.push([t('exports:cv.placeOfBirth'), p.placeOfBirth])
    if (present(p.nationality)) details.push([t('exports:cv.nationality'), p.nationality])
    if (present(p.mobile)) details.push([t('exports:cv.mobile'), p.mobile])
    if (present(p.email)) details.push([t('exports:cv.email'), p.email])
    if (present(p.address)) details.push([t('exports:cv.address'), p.address])
  }
  if (details.length > 0) pdf.keyValues(details, { columns: 1, labelFraction: 0.27, size: level.body })
  pdf.margins.right = MARGINS.right
  if (photoPlaced) {
    const used = startRemaining - pdf.remaining
    if (used < PHOTO.height + 8) pdf.spacer(PHOTO.height + 8 - used)
  }
  // Full-width lines under the photo, on the same label column as the details beside it (which were
  // set on a narrower measure): the particulars, and the next of kin only when asked for (default
  // off; primary contact only).
  const lines: [string, string][] = []
  const particularsLine = particulars(p, ctx)
  if (particularsLine) lines.push([t('exports:cv.particulars'), particularsLine])
  const kin = data.nextOfKin[0]
  if (options.includeNextOfKin && kin) {
    const who = present(kin.relationship) ? `${kin.name} (${kin.relationship})` : kin.name
    lines.push([t('exports:cv.nextOfKin'), [who, kin.phone, kin.phoneAlt, kin.email, kin.address].filter(present).join(', ')])
  }
  if (lines.length > 0) {
    const full = pdf.contentWidth
    const labelFraction = photoPlaced ? (0.27 * (full - PHOTO.width - PHOTO.gap)) / full : 0.27
    pdf.keyValues(lines, { columns: 1, labelFraction, size: level.body })
  }

  // Certificates and documents: valid, current records only.
  pdf.heading(t('exports:cv.certificates'), 2)
  const certs = cvCertificates(data.certificates, ctx)
  if (certs.length === 0) pdf.text(t('exports:cv.noCertificates'), { tone: 'muted' })
  else {
    pdf.table({
      size: level.table,
      zebra: true,
      columns: [
        { header: t('exports:columns.type'), width: 3.2 },
        { header: t('exports:columns.number'), width: 2 },
        { header: t('exports:columns.issued'), width: 1.45 },
        { header: t('exports:columns.expires'), width: 1.45 },
        { header: t('exports:columns.issuingAuthority'), width: 3 },
      ],
      rows: certs.map((c) => {
        const type = certificateTypeLabel(c, (key) => t(key))
        const grade = c.grade?.trim()
        return [
          grade ? `${type} (${grade})` : type,
          textCell(documentNumber(c.number, options.maskNumbers)),
          dateCell(c.issueDate, ctx),
          c.noExpiry ? t('exports:status.noExpiry') : dateCell(c.expiryDate, ctx),
          textCell(c.issuingAuthority ?? c.trainingCentre),
        ]
      }),
    })
  }

  // Sea service, newest first, then the totals by rank.
  pdf.heading(t('exports:cv.seaService'), 2)
  if (data.seaService.length === 0) pdf.text(t('exports:cv.noSeaService'), { tone: 'muted' })
  else {
    pdf.table({
      size: level.table,
      zebra: true,
      columns: [
        { header: t('exports:columns.vessel'), width: 2.3 },
        { header: t('exports:columns.vesselType'), width: 1.8 },
        { header: t('exports:columns.grtKw'), width: 1.55, align: 'right' },
        { header: t('exports:columns.rank'), width: 1.8 },
        { header: t('exports:columns.fromTo'), width: 2.6 },
        { header: t('exports:columns.duration'), width: 1.35, align: 'right' },
      ],
      rows: data.seaService.map((r) => [
        textCell(r.vesselName),
        textCell(r.vesselType),
        tonnage(r.grt, r.kw, ctx),
        textCell(r.rank),
        `${dateCell(r.signOnDate, ctx)} – ${r.signOffDate ? dateCell(r.signOffDate, ctx) : r.isCurrent ? t('exports:cv.present') : '–'}`,
        duration(r.days, ctx),
      ]),
    })
    const totals = seaServiceTotals(data.seaService, data.seaServiceSettings)
    if (totals.byRank.length > 0) {
      // The same table style as the two above (header fill, rules, zebra), half the width; the first
      // column header names it, so it needs no heading of its own.
      const right = pdf.margins.right
      pdf.margins.right = right + pdf.contentWidth / 2
      pdf.table({
        size: level.table,
        zebra: true,
        columns: [
          { header: t('exports:cv.totalsByRank'), width: 2.3 },
          { header: t('exports:columns.days'), width: 0.9, align: 'right' },
          { header: t('exports:columns.duration'), width: 1.4, align: 'right' },
        ],
        rows: [
          ...totals.byRank.map((r) => [textCell(r.rank), ctx.formatNumber(r.days), duration(r.days, ctx)]),
          [t('exports:cv.totalAll'), ctx.formatNumber(totals.totalDays), duration(totals.totalDays, ctx)],
        ],
      })
      pdf.margins.right = right
    }
  }

  return { pdf, photoSkipped }
}

export async function generateCv(data: ExportData, options: CvOptions, ctx: ExportContext): Promise<ExportResult> {
  for (let i = 0; i < CV_LEVELS.length; i += 1) {
    const level = CV_LEVELS[i]
    if (!level) break
    const built = await build(data, options, ctx, level)
    await ctx.yieldToUi?.()
    if (built.pdf.pageCount === 1) {
      const bytes = await built.pdf.save()
      return { bytes, pageCount: 1, fit: i === 0 ? 'fits' : 'shrunk', photoSkipped: built.photoSkipped }
    }
  }
  const level = CV_LEVELS[CONTINUED_LEVEL] ?? CV_LEVELS[0]
  const built = await build(data, options, ctx, level)
  await ctx.yieldToUi?.()
  const bytes = await built.pdf.save()
  return { bytes, pageCount: built.pdf.pageCount, fit: 'continued', photoSkipped: built.photoSkipped }
}
