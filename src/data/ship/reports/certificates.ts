/** Ship certificates list with survey windows: PDF and CSV. */
import { type AlertSettings, shipCertificateStatus, surveyWindows } from '@/domain/shipDue'
import type { ShipCertificate } from '@/domain/types'
import { type CsvValue, toCsvBytes } from '@/lib/csv'
import { certName, surveyModeWord, windowName } from './labels'
import { REPORT_CSV_MIME, REPORT_PDF_MIME, type ReportContext, type ReportResult, dateCell, numberCell, reportFileName, textCell } from './model'
import { safeRows, startPdf } from './pdfShared'

const col = (ctx: ReportContext, k: string): string => ctx.t(`shipregister:reports.columns.${k}`)

/** One row per survey window (certificate columns repeated); a certificate without windows gets one row. */
export function generateCertificatesCsv(certs: readonly ShipCertificate[], alerts: AlertSettings, ctx: ReportContext): ReportResult {
  const keys = ['certificate', 'number', 'authority', 'issuedIso', 'expiresIso', 'status', 'survey', 'window', 'opensIso', 'closesIso', 'windowStatus', 'doneIso', 'notes']
  const rows: CsvValue[][] = [keys.map((k) => col(ctx, k))]
  for (const cert of certs) {
    const status = shipCertificateStatus(cert, ctx.today, alerts)
    const base: CsvValue[] = [certName(cert, ctx.t), cert.number ? numberCell(cert.number, ctx) : '', cert.issuingAuthority ?? '', cert.issueDate ?? '', cert.expiryDate ?? '', ctx.t(`shipregister:certStatus.${status.status}`), surveyModeWord(cert.surveyMode, ctx.t)]
    const windows = surveyWindows(cert, ctx.today)
    if (windows.length === 0) rows.push([...base, '', '', '', '', '', cert.notes ?? ''])
    for (const w of windows) rows.push([...base, windowName(w, ctx.t), w.opens, w.closes, ctx.t(`shipregister:surveyStatus.${w.status}`), w.doneDate ?? '', cert.notes ?? ''])
  }
  return { bytes: toCsvBytes(rows), pageCount: null, fileName: reportFileName('certificates', ctx.today, 'csv'), mime: REPORT_CSV_MIME }
}

export async function generateCertificatesPdf(certs: readonly ShipCertificate[], alerts: AlertSettings, ctx: ReportContext): Promise<ReportResult> {
  const pdf = await startPdf(ctx, ctx.t('shipregister:reports.certificates.title'), { landscape: true })
  if (certs.length === 0) pdf.text(ctx.t('shipregister:reports.none'))
  else {
    pdf.table({
      columns: [
        { header: col(ctx, 'certificate'), width: 2.4 },
        { header: col(ctx, 'number'), width: 1.4 },
        { header: col(ctx, 'authority'), width: 1.8 },
        { header: col(ctx, 'issued'), width: 1.1 },
        { header: col(ctx, 'expires'), width: 1.1 },
        { header: col(ctx, 'status'), width: 1.1 },
        { header: col(ctx, 'survey'), width: 1.8 },
      ],
      rows: safeRows(
        certs.map((c) => [
          certName(c, ctx.t),
          numberCell(c.number, ctx),
          textCell(c.issuingAuthority),
          dateCell(c.issueDate, ctx),
          c.noExpiry ? ctx.t('shipregister:certStatus.no_expiry') : dateCell(c.expiryDate, ctx),
          ctx.t(`shipregister:certStatus.${shipCertificateStatus(c, ctx.today, alerts).status}`),
          surveyModeWord(c.surveyMode, ctx.t),
        ]),
      ),
    })
  }
  pdf.heading(ctx.t('shipregister:reports.certificates.windows'), 2)
  pdf.text(ctx.t('shipregister:verifyNoteSurvey'), { tone: 'muted' })
  const windowRows = certs.flatMap((c) =>
    surveyWindows(c, ctx.today).map((w) => [
      certName(c, ctx.t),
      windowName(w, ctx.t),
      dateCell(w.opens, ctx),
      dateCell(w.anniversary, ctx),
      dateCell(w.closes, ctx),
      ctx.t(`shipregister:surveyStatus.${w.status}`),
      dateCell(w.doneDate, ctx),
    ]),
  )
  if (windowRows.length === 0) pdf.text(ctx.t('shipregister:reports.noWindows'))
  else {
    pdf.table({
      columns: [
        { header: col(ctx, 'certificate'), width: 2.4 },
        { header: col(ctx, 'window'), width: 2.2 },
        { header: col(ctx, 'opens'), width: 1.1 },
        { header: col(ctx, 'anniversary'), width: 1.1 },
        { header: col(ctx, 'closes'), width: 1.1 },
        { header: col(ctx, 'status'), width: 1 },
        { header: col(ctx, 'done'), width: 1.1 },
      ],
      rows: safeRows(windowRows),
    })
  }
  const bytes = await pdf.save()
  return { bytes, pageCount: pdf.pageCount, fileName: reportFileName('certificates', ctx.today, 'pdf'), mime: REPORT_PDF_MIME }
}
