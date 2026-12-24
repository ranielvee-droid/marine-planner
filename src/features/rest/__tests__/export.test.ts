import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { seedDemo } from '@/app/seed'
import { MemoryAttachmentStore } from '@/data/attachments/store'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { assignmentsRepo, personsRepo, restDaysRepo, shipsRepo, watchSchedulesRepo } from '@/data/repositories'
import { dayStart } from '@/domain/restHours'
import { formatYmdDisplay } from '@/design/dates'
import { toTranslate } from '@/features/exports/model'
import { displayOffset } from '@/features/home/dashboard'
import { i18n, initI18n } from '@/i18n'
import { extractPdfText } from '@/test/pdfText'
import { makeTestDb } from '@/test/utils'

import { type RestExportContext, buildRecord, restFileName, writeRecord } from '../exports/record'
import { dayName, monthName } from '../format'
import { type MonthInput, planOf } from '../model'
import type { RestData } from '../useRestData'

const NOW = '2026-12-24T08:00:00.000Z'
const TODAY = '2026-12-24'
let db: SqlJsDatabase
let ctx: RestExportContext

beforeAll(async () => {
  await initI18n('en')
  ctx = {
    t: toTranslate(i18n),
    monthName: monthName('2026-12', 'en'),
    dayLabel: (d) => dayName(d, 'en'),
    offsetLabel: displayOffset,
    hours: (m) => `${m / 60} h`,
    madeOn: formatYmdDisplay(TODAY, 'en'),
    now: () => new Date(NOW),
  }
})
beforeEach(async () => {
  db = await makeTestDb()
  await seedDemo(db, () => NOW, { attachmentStore: new MemoryAttachmentStore() })
})
afterEach(() => db.close())

async function load(): Promise<{ data: RestData; input: MonthInput }> {
  const person = (await personsRepo.first(db))!
  const assignment = (await assignmentsRepo.getCurrent(db, person.id))!
  const [ship, schedule, days] = await Promise.all([
    shipsRepo.get(db, assignment.shipId),
    watchSchedulesRepo.getForAssignment(db, assignment.id),
    restDaysRepo.list(db, person.id, '2026-11-22', '2027-01-03'),
  ])
  const data = { person, assignment, ship, schedule, days }
  return { data, input: { month: '2026-12', days, now: dayStart(TODAY, 0)! + 480, today: TODAY, offsetMinutes: 0, plan: planOf(schedule, 0) } }
}

describe('the monthly record', () => {
  it('names the file by type and month only', () => {
    expect(restFileName('2026-12', 'pdf')).toBe('Rest-hours_2026-12.pdf')
  })

  it('prints every date, the figures, the breach and the lines to sign on one page', async () => {
    const { data, input } = await load()
    const { bytes, pageCount } = await writeRecord(await buildRecord(db, data, input), 'pdf', ctx)
    expect(pageCount).toBe(1)
    const text = (await extractPdfText(bytes)).join('\n')
    for (const part of ['Record of hours of rest', data.ship!.name, data.person!.fullName, 'Not recorded', 'Below the limit', 'Signature of the seafarer', 'STCW']) expect(text).toContain(part)
    // The figure under 10 h in any 24 h is starred.
    expect(text).toMatch(/9 \*|9\.0 \*/)
    const { writeFile } = await import('node:fs/promises')
    if (process.env.REST_PDF_OUT) await writeFile(process.env.REST_PDF_OUT, bytes)
  })

  it('prints long remarks in full: in the row, or on the next page when there are many', async () => {
    const { data, input } = await load()
    const long = 'Called out for the pilot at 02:30, then stand-by on the bridge until the berth was free, with the Master informed.'
    const write = async (dates: (d: string) => boolean) => {
      const days = data.days.map((d) => (dates(d.day) ? { ...d, comment: long } : d))
      const file = await writeRecord(await buildRecord(db, { ...data, days }, { ...input, days }), 'pdf', ctx)
      if (process.env.REST_PDF_OUT) await (await import('node:fs/promises')).writeFile(`${process.env.REST_PDF_OUT}.${file.pageCount}.pdf`, file.bytes)
      return { pageCount: file.pageCount, text: (await extractPdfText(file.bytes)).join(' ').replace(/\s+/g, ' ') }
    }
    const one = await write((d) => d === '2026-12-02')
    expect(one.pageCount).toBe(1)
    expect(one.text).toContain('with the Master informed.')
    const many = await write((d) => d < '2026-12-09')
    expect(many.pageCount).toBe(2)
    expect(many.text).toContain('Remarks in full')
    expect(many.text.match(/with the Master informed\./g)).toHaveLength(8)
  })

  it('writes a CSV row for each recorded day only, and never a day that is not over', async () => {
    const { data, input } = await load()
    const { bytes } = await writeRecord(await buildRecord(db, data, input), 'csv', ctx)
    const lines = new TextDecoder().decode(bytes).replace(/^\uFEFF/, '').trim().split(/\r?\n/)
    expect(lines).toHaveLength(1 + 22)
    expect(lines.some((l) => l.startsWith('2026-12-24'))).toBe(false)
    expect(lines.some((l) => l.startsWith('2026-12-09'))).toBe(false)
    expect(lines.find((l) => l.startsWith('2026-12-15'))).toContain('Below the limit: 24')
  })

  it('gives each ship its own page when the month has two contracts', async () => {
    const { data, input } = await load()
    const other = await shipsRepo.create(db, { name: 'MV Second' } as never)
    const later = await assignmentsRepo.create(db, { ...(data.assignment as object), id: undefined, shipId: other.id, rank: 'Second Officer', signOnDate: '2026-12-20' } as never)
    const days = data.days.map((d) => (d.day >= '2026-12-20' ? { ...d, assignmentId: later.id } : d))
    const record = await buildRecord(db, { ...data, days }, { ...input, days })
    expect(record.pages).toHaveLength(2)
    expect(record.pages.map((p) => p.ship)).toEqual([data.ship!.name, 'MV Second'])
    expect(record.pages[1]!.rows.filter((r) => r.kind === 'recorded').every((r) => r.day >= '2026-12-20')).toBe(true)
  })
})
