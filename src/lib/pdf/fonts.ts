/**
 * Fonts bundled for PDF export: Atkinson Hyperlegible Next, Regular and Bold (SIL OFL 1.1, see
 * ./fonts/OFL.txt). They are static TrueType instances (wght 400 and 700) of the variable WOFF2
 * files in `@fontsource-variable/atkinson-hyperlegible-next`, latin and latin-ext merged, made by
 * `scripts/make-pdf-fonts.py`: fontkit cannot subset WOFF2 glyph tables, so the WOFF2 files cannot
 * be embedded directly.
 *
 * The bytes are inlined as base64 data URLs (`?inline`), so nothing is fetched; import this
 * module lazily (`await import('@/lib/pdf')`) to keep ~130 KB out of the main bundle.
 */
import boldDataUrl from './fonts/AtkinsonHyperlegibleNext-Bold.ttf?inline'
import regularDataUrl from './fonts/AtkinsonHyperlegibleNext-Regular.ttf?inline'
import { fromBase64 } from '@/data/platform/files'

export interface PdfFontBytes {
  regular: Uint8Array
  bold: Uint8Array
}

let cached: PdfFontBytes | null = null

/** The bundled TTF bytes (decoded once). */
export function bundledFontBytes(): PdfFontBytes {
  cached ??= { regular: fromBase64(regularDataUrl), bold: fromBase64(boldDataUrl) }
  return cached
}
