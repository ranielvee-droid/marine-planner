/**
 * The almanac check (owner's rule: "Check sun, star and planet GHA/Dec against the Nautical Almanac on at
 * least 5 dates. They must agree within 0.2′."), shipped in the app: the app's GHA (SHA for a star) and Dec
 * at the five check instants, for the same bodies as docs/navigation/almanac-check.md, and a printable sheet
 * with empty columns for the printed values. Figures come from the navigation core (loaded lazily, passed in).
 */
import type { TFunction } from 'i18next'

import { type SavedExport, saveExportFile } from '@/data/platform/files'
import type { BodyId } from '@/lib/astro'

import type { Astro } from './astro'
import { pdfText } from './logExport'
import { ALMANAC_CHECK_DATES } from './model'

/**
 * The stars of the check table: spread in SHA and declination, with the two close binaries (Sirius, Rigil
 * Kentaurus) and Polaris. The same list as `TABLE_STARS` in src/lib/astro/testing/instants.ts (a test keeps
 * them equal), which generates docs/navigation/almanac-check.md.
 */
export const CHECK_STARS = ['Sirius', 'Canopus', 'Arcturus', 'Vega', 'Rigil Kentaurus', 'Achernar', 'Kochab', 'Polaris'] as const

/** Aries, the Sun, the Moon and the planets: GHA. */
export const CHECK_GHA_BODIES = ['aries', 'sun', 'moon', 'venus', 'mars', 'jupiter', 'saturn'] as const

export interface CheckRow {
  /** `aries`, a body id, or `star:<name>`. */
  id: 'aries' | BodyId
  /** GHA for Aries, the Sun, Moon and planets; SHA for a star. */
  angle: 'gha' | 'sha'
  /** As the app shows it ("114° 27.7′"), rounded to 0.1′ like the almanac. */
  hourAngle: string
  /** "S 21° 09.6′", or "" for Aries. */
  dec: string
  /** A close double star: check it before use. */
  caution: boolean
}

export interface CheckDate {
  /** YYYY-MM-DD and HH:MM:SS (UT). */
  date: string
  clock: string
  utc: Date
  rows: CheckRow[]
  /** The other daily-page figures: Sun SD and Moon HP (′, one decimal), the equation of time. */
  sunSd: string
  moonHp: string
  eot: string
}

/** The five check instants with the app's values. Times are UT, taken as UT1 (DUT1 = 0), like the almanac. */
export function almanacCheckDates(astro: Astro): CheckDate[] {
  return ALMANAC_CHECK_DATES.map((d) => {
    const utc = new Date(`${d.date}T${d.clock}Z`)
    const page = astro.almanacPage(utc)
    const rows: CheckRow[] = CHECK_GHA_BODIES.map((id) => {
      if (id === 'aries') return { id, angle: 'gha', hourAngle: astro.formatHourAngle(page.ghaAries), dec: '', caution: false }
      const p = id === 'sun' ? page.sun : id === 'moon' ? page.moon : page.planets[id]
      return { id, angle: 'gha', hourAngle: astro.formatHourAngle(p.gha), dec: astro.formatDec(p.dec), caution: false }
    })
    for (const name of CHECK_STARS) {
      const star = page.stars.find((s) => s.body === `star:${name}`)
      if (!star) continue
      rows.push({ id: star.body, angle: 'sha', hourAngle: astro.formatHourAngle(star.sha), dec: astro.formatDec(star.dec), caution: Boolean(star.caution) })
    }
    return {
      date: d.date,
      clock: d.clock,
      utc,
      rows,
      sunSd: page.sun.sdMin !== undefined ? page.sun.sdMin.toFixed(1) : '',
      moonHp: page.moon.hpMin !== undefined ? page.moon.hpMin.toFixed(1) : '',
      eot: astro.formatEquationOfTime(page.equationOfTime.minutes),
    }
  })
}

export interface CheckSheetContext {
  t: TFunction
  /** The row's name ("Aries", "Sun", "Sirius"). */
  rowName: (row: CheckRow) => string
  /** "15 Jan 2026" for a check date. */
  formatDate: (ymd: string) => string
  /** "14 Dec 2026", for the PDF footer. */
  generatedOn: string
  /** Today as YYYYMMDD for the file name. */
  stamp: string
}

/** The check sheet: the steps and the 0.2′ rule, then one table per date with the printed columns empty. */
export async function buildAlmanacCheckPdf(dates: readonly CheckDate[], ctx: CheckSheetContext): Promise<Uint8Array<ArrayBuffer>> {
  const { createPdf } = await import('@/lib/pdf')
  const { t } = ctx
  const title = t('navigation:almanac.check.pdfTitle')
  const pdf = await createPdf({ title, generatedOn: ctx.generatedOn, landscape: true })
  pdf.heading(title, 1)
  pdf.text(t('common:disclaimer.crossCheck'), { tone: 'muted' })
  pdf.text(pdfText(t('navigation:almanac.check.pdfIntro')))
  pdf.text(pdfText(`1. ${t('navigation:almanac.check.pdfStep1')}`))
  pdf.text(pdfText(`2. ${t('navigation:almanac.check.pdfStep2')}`))
  pdf.text(pdfText(`3. ${t('navigation:almanac.check.pdfStep3')}`))
  pdf.text(pdfText(t('navigation:almanac.check.polarisNote')), { tone: 'muted' })
  pdf.text(pdfText(t('navigation:almanac.cautionNote')), { tone: 'muted' })
  for (const d of dates) {
    pdf.spacer(6)
    pdf.heading(pdfText(t('navigation:almanac.check.dateTitle', { date: ctx.formatDate(d.date), time: d.clock.slice(0, 5) })), 2)
    pdf.table({
      size: 9,
      zebra: false,
      columns: [
        { header: t('navigation:almanac.check.colBody'), width: 2.4 },
        { header: pdfText(t('navigation:almanac.check.colAppGha')), width: 1.6, align: 'right' },
        { header: pdfText(t('navigation:almanac.check.colAppDec')), width: 1.6, align: 'right' },
        { header: pdfText(t('navigation:almanac.check.colPrintedGha')), width: 1.7 },
        { header: pdfText(t('navigation:almanac.check.colPrintedDec')), width: 1.7 },
        { header: pdfText(t('navigation:almanac.check.colDiffGha')), width: 1.7 },
        { header: pdfText(t('navigation:almanac.check.colDiffDec')), width: 1.5 },
        { header: pdfText(t('navigation:almanac.check.colWithin')), width: 1.1 },
      ],
      rows: d.rows.map((r) => [
        pdfText(`${ctx.rowName(r)}${r.caution ? ' (!)' : ''} (${r.angle === 'gha' ? 'GHA' : 'SHA'})`),
        pdfText(r.hourAngle),
        pdfText(r.dec || '-'),
        '',
        r.dec ? '' : '-',
        '',
        r.dec ? '' : '-',
        '',
      ]),
    })
    pdf.text(pdfText(t('navigation:almanac.check.pdfDayValues', { sd: d.sunSd, hp: d.moonHp, eot: d.eot })), { tone: 'muted' })
  }
  return pdf.save()
}

export async function exportAlmanacCheckPdf(dates: readonly CheckDate[], ctx: CheckSheetContext, save = saveExportFile): Promise<SavedExport> {
  const bytes = await buildAlmanacCheckPdf(dates, ctx)
  return save(`seafarer-assistant-almanac-check-${ctx.stamp}.pdf`, bytes, 'application/pdf')
}
