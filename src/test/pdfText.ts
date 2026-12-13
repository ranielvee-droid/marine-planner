/**
 * Test helper: extracts the text drawn on each page of a PDF made by pdf-lib (parsed back with
 * pdf-lib itself). Handles embedded Type0 fonts (2-byte glyph codes mapped through the font's
 * ToUnicode CMap) and standard 14 fonts (1-byte WinAnsi, read as Latin-1). One string per `Tj`.
 */
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFRef, PDFStream, decodePDFRawStream } from 'pdf-lib'

function streamBytes(stream: PDFStream): Uint8Array {
  if (stream instanceof PDFRawStream) return decodePDFRawStream(stream).decode()
  return stream.getContents()
}

function hexPairs(hex: string, width: number): number[] {
  const out: number[] = []
  for (let i = 0; i + width <= hex.length; i += width) out.push(parseInt(hex.slice(i, i + width), 16))
  return out
}

function codePointsToString(hex: string): string {
  return String.fromCodePoint(...hexPairs(hex, 4).filter((n) => n < 0xd800 || n > 0xdfff))
}

/** glyph code → text, from a ToUnicode CMap (bfchar and bfrange). */
function parseToUnicode(cmap: string): Map<number, string> {
  const map = new Map<number, string>()
  for (const block of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const m of (block[1] ?? '').matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) map.set(parseInt(m[1] ?? '0', 16), codePointsToString(m[2] ?? ''))
  }
  for (const block of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const m of (block[1] ?? '').matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
      const lo = parseInt(m[1] ?? '0', 16)
      const hi = parseInt(m[2] ?? '0', 16)
      const start = parseInt(m[3] ?? '0', 16)
      for (let c = lo; c <= hi; c += 1) map.set(c, String.fromCodePoint(start + (c - lo)))
    }
  }
  return map
}

interface FontDecoder {
  decode(hex: string): string
}

function fontDecoder(doc: PDFDocument, fontDict: PDFDict): FontDecoder {
  const subtype = fontDict.lookup(PDFName.of('Subtype'))
  const toUnicode = fontDict.lookup(PDFName.of('ToUnicode'))
  if (subtype === PDFName.of('Type0') && toUnicode instanceof PDFStream) {
    const map = parseToUnicode(new TextDecoder().decode(streamBytes(toUnicode)))
    return { decode: (hex) => hexPairs(hex, 4).map((code) => map.get(code) ?? '�').join('') }
  }
  void doc
  return { decode: (hex) => String.fromCharCode(...hexPairs(hex, 2)) }
}

/** Text of every page, one entry per page; lines are the strings drawn with `Tj`, joined by "\n". */
export async function extractPdfText(bytes: Uint8Array): Promise<string[]> {
  const doc = await PDFDocument.load(bytes)
  return doc.getPages().map((page) => {
    const fonts = page.node.Resources()?.lookup(PDFName.of('Font'))
    const decoders = new Map<string, FontDecoder>()
    if (fonts instanceof PDFDict) {
      for (const [name, ref] of fonts.entries()) {
        const dict = ref instanceof PDFRef ? doc.context.lookup(ref) : ref
        if (dict instanceof PDFDict) decoders.set(name.decodeText(), fontDecoder(doc, dict))
      }
    }
    const contents = page.node.Contents()
    const streams: PDFStream[] = []
    if (contents instanceof PDFStream) streams.push(contents)
    else if (contents instanceof PDFArray) {
      for (let i = 0; i < contents.size(); i += 1) {
        const s = contents.lookup(i)
        if (s instanceof PDFStream) streams.push(s)
      }
    }
    const lines: string[] = []
    let decoder: FontDecoder | undefined
    for (const stream of streams) {
      const ops = new TextDecoder('latin1').decode(streamBytes(stream))
      for (const m of ops.matchAll(/\/([^\s/<>[\]()]+)\s+[\d.]+\s+Tf|<([0-9A-Fa-f]*)>\s*Tj/g)) {
        if (m[1] !== undefined) decoder = decoders.get(m[1])
        else if (m[2] !== undefined && decoder) lines.push(decoder.decode(m[2]))
      }
    }
    return lines.join('\n')
  })
}
