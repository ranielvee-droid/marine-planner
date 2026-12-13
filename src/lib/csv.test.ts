import { describe, expect, it } from 'vitest'
import { CSV_MIME, UTF8_BOM, csvCell, escapeFormula, toCsv, toCsvBytes } from './csv'

describe('csv', () => {
  it('quotes fields with commas, quotes and line breaks (RFC 4180) and ends records with CRLF', () => {
    expect(toCsv([['Type', 'Number', 'Notes'], ['Passport', 'P0000000A', 'Kept at "home", safe'], ['COC', 'C-1', 'line one\nline two']])).toBe(
      'Type,Number,Notes\r\nPassport,P0000000A,"Kept at ""home"", safe"\r\nCOC,C-1,"line one\nline two"\r\n',
    )
    expect(toCsv([])).toBe('')
    expect(toCsv([['a']], { eol: '\n' })).toBe('a\n')
  })

  it('writes empty, numeric and boolean cells', () => {
    expect(toCsv([[null, undefined, '', 0, -3.5, Number.NaN, true, false]])).toBe(',,,0,-3.5,,true,false\r\n')
  })

  it('neutralises formulas (CSV injection) in text cells', () => {
    for (const evil of ['=HYPERLINK("http://x")', '+1+1', '-2+3', '@SUM(A1)', '\t=1', '\r=1']) {
      expect(csvCell(evil).replace(/^"/, '').startsWith("'"), evil).toBe(true)
    }
    expect(escapeFormula('=1')).toBe("'=1")
    expect(escapeFormula('Passport')).toBe('Passport')
    // R2-10: leading whitespace does not hide a formula.
    expect(escapeFormula(' =1')).toBe("' =1")
    expect(escapeFormula('  +SUM(A1)')).toBe("'  +SUM(A1)")
    expect(escapeFormula('\n@cmd')).toBe("'\n@cmd")
    expect(csvCell(' =1')).toBe("' =1")
    expect(escapeFormula(' Passport')).toBe(' Passport')
    expect(csvCell('=1,2')).toBe('"\'=1,2"')
    expect(csvCell('a=b')).toBe('a=b')
    // Real numbers stay numbers.
    expect(csvCell(-5)).toBe('-5')
  })

  it('adds a UTF-8 BOM so Excel reads Filipino names', () => {
    const bytes = toCsvBytes([['Señor Niño']])
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])
    expect(new TextDecoder().decode(bytes)).toBe('Señor Niño\r\n')
    expect(new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes).startsWith(UTF8_BOM)).toBe(true)
    expect(Array.from(toCsvBytes([['a']], { bom: false }))).toEqual([0x61, 0x0d, 0x0a])
    expect(CSV_MIME).toContain('text/csv')
  })
})
