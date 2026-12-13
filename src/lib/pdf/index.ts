/**
 * PDF export helpers (pdf-lib + @pdf-lib/fontkit, MIT). Import lazily from screens:
 *   const { createPdf } = await import('@/lib/pdf')
 * Save or share the bytes with `saveExportFile` / `shareExportFile` from `@/data/platform/files`.
 */
export * from './document'
export { bundledFontBytes, type PdfFontBytes } from './fonts'
