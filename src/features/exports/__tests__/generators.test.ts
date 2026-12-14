import { PDFDocument } from 'pdf-lib'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { DEMO_BANK_ACCOUNT_NUMBER, seedDemo } from '@/app/seed'
import { MemoryAttachmentStore } from '@/data/attachments/store'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { SETTINGS as DEFAULT_SETTINGS } from '@/domain/settings'
import type { Certificate } from '@/domain/types'
import { i18n, initI18n } from '@/i18n'
import { formatYmd } from '@/lib/dates'
import { extractPdfText } from '@/test/pdfText'
import { makeTestDb } from '@/test/utils'

import { generateRegisterCsv } from '../generators/csv'
import { generateCv } from '../generators/cv'
import { generateRegisterPdf } from '../generators/registerPdf'
import { loadExportData } from '../loadExportData'
import { toTranslate, DEFAULT_OPTIONS, type ExportContext, type ExportData, exportFileName } from '../model'

const NOW = '2026-12-13T08:00:00.000Z'
const TODAY = '2026-12-13'

let db: SqlJsDatabase
let files: MemoryAttachmentStore
let ctx: ExportContext

beforeAll(async () => {
  await initI18n('en')
  ctx = {
    t: toTranslate(i18n),
    formatDate: (ymd) => formatYmd(ymd, 'en'),
    formatNumber: (n) => new Intl.NumberFormat('en').format(n),
    now: () => new Date(NOW),
    today: TODAY,
    alerts: DEFAULT_SETTINGS.alerts,
  }
})

beforeEach(async () => {
  db = await makeTestDb()
  files = new MemoryAttachmentStore()
  await seedDemo(db, () => NOW, { attachmentStore: files })
})
afterEach(async () => {
  await db.close()
})

async function demoData(includePhoto = false): Promise<ExportData> {
  return loadExportData(db, { today: TODAY, seaServiceSettings: DEFAULT_SETTINGS.seaService, includePhoto, store: files })
}

async function pdfText(bytes: Uint8Array): Promise<string[]> {
  expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-')
  return extractPdfText(bytes)
}

function fakeCert(i: number, overrides: Partial<Certificate> = {}): Certificate {
  return {
    id: `c${i}`,
    personId: 'p1',
    typeKey: 'bt',
    customType: null,
    category: 'stcw',
    number: `NUM-${String(i).padStart(5, '0')}`,
    title: `Sample course number ${i} with a reasonably long official title`,
    issuingAuthority: 'Example Maritime Authority',
    placeOfIssue: 'Sample City',
    trainingCentre: null,
    courseStartDate: null,
    courseEndDate: null,
    issueDate: '2024-01-01',
    expiryDate: '2029-01-01',
    noExpiry: false,
    revalidationDate: null,
    grade: null,
    workflow: 'none',
    originalLocation: 'with_me',
    originalLocationNote: null,
    supersededById: null,
    notes: i % 3 === 0 ? 'Sample note that wraps onto a second line in the notes column of the table' : null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

describe('file names', () => {
  it('carry the document type and the date only', () => {
    expect(exportFileName('cv', TODAY)).toBe('CV_2026-12-13.pdf')
    expect(exportFileName('registerPdf', TODAY)).toBe('Certificate-register_2026-12-13.pdf')
    expect(exportFileName('registerCsv', TODAY)).toBe('Certificate-register_2026-12-13.csv')
  })
})

describe('CV', () => {
  it('fits the demo profile on one A4 page with photo and next of kin, without bank details', async () => {
    const data = await demoData(true)
    expect(data.photo).not.toBeNull()
    const result = await generateCv(data, { maskNumbers: false, includePhoto: true, includeNextOfKin: true }, ctx)
    expect(result.pageCount).toBe(1)
    expect(result.fit).toBe('fits')
    expect(result.photoSkipped).toBe(false)
    const doc = await PDFDocument.load(result.bytes)
    expect(doc.getPageCount()).toBe(1)
    const { width, height } = doc.getPage(0).getSize()
    expect([Math.round(width), Math.round(height)]).toEqual([595, 842])
    const [text = ''] = await pdfText(result.bytes)
    for (const expected of ['Sample Officer', 'Third Officer', 'Filipino', '14 Mar 1998', 'sample.officer@example.com', 'P0000000A', 'COC-0000002', 'MV Example Carrier', 'MV Sample Trader', 'Totals by rank', 'Deck Cadet', 'Sample Relative', 'Page 1 of 1']) {
      expect(text).toContain(expected)
    }
    // One-line facts are comma prose, never joined with " · " (craft rule D2).
    expect(text).not.toContain('·')
    expect(text).toMatch(/Sample Relative \(Mother\), \+63/)
    // Bank details are never printed, whatever the options.
    expect(text).not.toContain(DEMO_BANK_ACCOUNT_NUMBER)
    expect(text).not.toContain('Example Bank')
    expect(text).not.toContain('EXMPPHM1')
    expect(new TextDecoder('latin1').decode(result.bytes)).not.toContain(DEMO_BANK_ACCOUNT_NUMBER)
  })

  it('lists valid current documents only: renewed and expired ones are left out', async () => {
    const result = await generateCv(await demoData(), DEFAULT_OPTIONS.cv, ctx)
    const [text = ''] = await pdfText(result.bytes)
    expect(text).toContain('COC-0000002')
    expect(text).not.toContain('COC-0000001')
    expect(text).not.toContain('AFF-0000000')
    expect(text).toContain('No expiry')
    // Defaults: no next of kin.
    expect(text).not.toContain('Sample Relative')
  })

  it('masks document numbers to their last 4 characters', async () => {
    const result = await generateCv(await demoData(), { ...DEFAULT_OPTIONS.cv, maskNumbers: true }, ctx)
    const [text = ''] = await pdfText(result.bytes)
    expect(text).not.toContain('P0000000A')
    expect(text).not.toContain('COC-0000002')
    expect(text).toContain('•••• 000A')
    expect(text).toContain('•••• 0002')
  })

  it('reports a skipped photo when none is stored', async () => {
    const data = { ...(await demoData()), photo: null }
    const result = await generateCv(data, { ...DEFAULT_OPTIONS.cv, includePhoto: true }, ctx)
    expect(result.photoSkipped).toBe(true)
    expect(result.pageCount).toBe(1)
  })

  it('shrinks a long history onto one page, then continues on page 2 with a clear note', async () => {
    const base = await demoData()
    const record = base.seaService[0]!
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ ...record, key: `k${i}`, vesselName: `MV Sample ${i}` }))
    const shrunk = await generateCv({ ...base, seaService: many(9) }, DEFAULT_OPTIONS.cv, ctx)
    expect(shrunk.pageCount).toBe(1)
    expect(shrunk.fit).toBe('shrunk')

    const long = await generateCv({ ...base, seaService: many(60) }, DEFAULT_OPTIONS.cv, ctx)
    expect(long.fit).toBe('continued')
    expect(long.pageCount).toBeGreaterThan(1)
    const pages = await pdfText(long.bytes)
    expect(pages[0]).toContain(`Page 1 of ${long.pageCount}, continued on the next page`)
    // The sea-service header repeats on the next page.
    expect(pages[1]).toContain('GRT / kW')
  })
})

describe('register PDF', () => {
  it('is A4 landscape with the name, the date, the filter and a status word per row', async () => {
    const result = await generateRegisterPdf(await demoData(), DEFAULT_OPTIONS.registerPdf, ctx)
    const doc = await PDFDocument.load(result.bytes)
    const { width, height } = doc.getPage(0).getSize()
    expect(width).toBeGreaterThan(height)
    const text = (await pdfText(result.bytes)).join('\n')
    for (const expected of ['Certificate register', 'Sample Officer', '13 Dec 2026', 'All documents', 'Expired, in renewal', 'Valid', 'Expiring soon', 'At the agency', 'No expiry']) {
      expect(text).toContain(expected)
    }
    expect(text).not.toContain('·')
    expect(text).not.toContain('COC-0000001')
    expect(text).not.toContain(DEMO_BANK_ACCOUNT_NUMBER)
  })

  it('repeats the table header on every page and numbers the pages (40 documents)', async () => {
    const certs = Array.from({ length: 40 }, (_, i) => fakeCert(i))
    const result = await generateRegisterPdf({ person: { fullName: 'Sample Officer', rank: 'Third Officer' }, certificates: certs }, DEFAULT_OPTIONS.registerPdf, ctx)
    expect(result.pageCount).toBeGreaterThan(1)
    const pages = await pdfText(result.bytes)
    expect(pages).toHaveLength(result.pageCount!)
    pages.forEach((page, i) => {
      expect(page).toContain('Issuing authority')
      expect(page).toContain('Original kept')
      expect(page).toContain(`Page ${i + 1} of ${pages.length}`)
    })
    const all = pages.join('\n')
    for (let i = 0; i < 40; i += 1) expect(all).toContain(`NUM-${String(i).padStart(5, '0')}`)
  })

  it('filters valid-only and expiring/expired, adds renewal history on request and masks numbers', async () => {
    const data = await demoData()
    const valid = (await pdfText((await generateRegisterPdf(data, { ...DEFAULT_OPTIONS.registerPdf, filter: 'valid' }, ctx)).bytes)).join('\n')
    expect(valid).not.toContain('AFF-0000000')
    expect(valid).toContain('P0000000A')
    const attention = (await pdfText((await generateRegisterPdf(data, { ...DEFAULT_OPTIONS.registerPdf, filter: 'attention' }, ctx)).bytes)).join('\n')
    expect(attention).toContain('AFF-0000000')
    expect(attention).toContain('MED-0000000')
    expect(attention).not.toContain('SIRB-0000000')
    const history = (await pdfText((await generateRegisterPdf(data, { ...DEFAULT_OPTIONS.registerPdf, includeSuperseded: true }, ctx)).bytes)).join('\n')
    expect(history).toContain('COC-0000001')
    expect(history).toContain('Superseded')
    const masked = (await pdfText((await generateRegisterPdf(data, { ...DEFAULT_OPTIONS.registerPdf, maskNumbers: true }, ctx)).bytes)).join('\n')
    expect(masked).not.toContain('P0000000A')
    expect(masked).toContain('•••• 000A')
  })
})

describe('register CSV', () => {
  const decode = (bytes: Uint8Array): string => new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes)

  it('writes the header, ISO dates and the category, UTF-8 with a BOM', async () => {
    const result = await generateRegisterCsv(await demoData(), DEFAULT_OPTIONS.registerCsv, ctx)
    const text = decode(result.bytes)
    expect(text.startsWith('﻿')).toBe(true)
    const lines = text.slice(1).split('\r\n')
    expect(lines[0]).toBe('Category,Type,Title,Number,Issuing authority,Place of issue,Date of issue,Expiry date,Status,Original kept,Notes')
    expect(text).toMatch(/Identity and travel,Passport,,P0000000A,Example Foreign Affairs Office,Sample City,\d{4}-\d{2}-\d{2},\d{4}-\d{2}-\d{2},Valid/)
    expect(text).not.toContain(DEMO_BANK_ACCOUNT_NUMBER)
    expect(text).not.toContain('COC-0000001')
  })

  it('neutralises formula cells and keeps ñ', async () => {
    const certs = [fakeCert(1, { number: '=cmd|"/c calc"!A1', notes: 'Señor Niño, +63 900', issuingAuthority: '@SUM(A1)', title: '-2+3' })]
    const text = decode((await generateRegisterCsv({ certificates: certs }, DEFAULT_OPTIONS.registerCsv, ctx)).bytes)
    const row = text.split('\r\n')[1] ?? ''
    expect(row).toContain(`"'=cmd|""/c calc""!A1"`)
    expect(row).toContain("'@SUM(A1)")
    expect(row).toContain("'-2+3")
    expect(row).toContain('"Señor Niño, +63 900"')
    expect(row).not.toMatch(/(^|,)=/)
  })

  it('masks numbers when asked', async () => {
    const text = decode((await generateRegisterCsv(await demoData(), { ...DEFAULT_OPTIONS.registerCsv, maskNumbers: true }, ctx)).bytes)
    expect(text).not.toContain('P0000000A')
    expect(text).toContain('•••• 000A')
  })
})
