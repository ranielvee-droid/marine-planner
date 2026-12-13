import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { createCertificate, renewCertificate } from '@/data/repositories/certificates'
import { combineProviders, emptyItemsProvider } from '@/features/home/statusProvider'
import { initI18n } from '@/i18n'
import { makeTestDb, seedPerson } from '@/test/utils'
import { lockStore, resetLockStore } from '@/data/security/lockStore'
import { certificateHref, certificatesProvider, createCertificatesProvider } from './dashboardProvider'

const TODAY = '2026-12-13'
let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
  await initI18n('en')
})
afterEach(async () => {
  await db.close()
})

describe('certificatesProvider', () => {
  it('lists expired records as overdue and records inside the window as expiring soon', async () => {
    const personId = (await seedPerson(db)).id
    const expired = await createCertificate(db, { personId, typeKey: 'aff', expiryDate: '2026-12-01' })
    const today = await createCertificate(db, { personId, typeKey: 'medical', expiryDate: TODAY })
    const soon = await createCertificate(db, { personId, typeKey: 'coe', expiryDate: '2027-02-01' })
    await createCertificate(db, { personId, typeKey: 'coc', expiryDate: '2028-01-01' })
    await createCertificate(db, { personId, typeKey: 'yellow_fever', noExpiry: true })
    await createCertificate(db, { personId, customType: 'Undated draft' })
    const query = { db, today: TODAY, windowMonths: 3 }
    expect(await certificatesProvider.overdue(query)).toEqual([
      { id: expired.id, title: 'Advanced fire fighting (AFF)', source: 'certificate', daysLeft: -12, href: `/me/certificates/${expired.id}` },
    ])
    expect((await certificatesProvider.expiringSoon(query)).map((i) => [i.title, i.daysLeft])).toEqual([
      ['Medical certificate (PEME)', 0],
      ['Flag endorsement (COE)', 50],
    ])
    expect((await certificatesProvider.expiringSoon(query)).map((i) => i.id)).toEqual([today.id, soon.id])
  })

  it('applies the 6-month rule to passports even with a narrower window, and skips renewed records', async () => {
    const personId = (await seedPerson(db)).id
    const passport = await createCertificate(db, { personId, typeKey: 'passport', expiryDate: '2027-05-01' })
    const old = await createCertificate(db, { personId, typeKey: 'sirb', expiryDate: '2026-11-01' })
    await renewCertificate(db, old.id, { expiryDate: '2031-11-01' })
    const query = { db, today: TODAY, windowMonths: 1 }
    expect((await certificatesProvider.expiringSoon(query)).map((i) => i.id)).toEqual([passport.id])
    expect(await certificatesProvider.overdue(query)).toEqual([])
  })

  it('custom labels, a person filter, and combining with other providers', async () => {
    const a = (await seedPerson(db)).id
    const b = (await seedPerson(db, { fullName: 'Other' })).id
    await createCertificate(db, { personId: a, customType: 'Crane course', expiryDate: '2026-12-01' })
    await createCertificate(db, { personId: b, typeKey: 'coc', expiryDate: '2026-11-01' })
    const query = { db, today: TODAY, windowMonths: 6 }
    const mine = createCertificatesProvider({ personId: a, label: (c) => `#${c.customType ?? ''}` })
    expect((await mine.overdue(query)).map((i) => i.title)).toEqual(['#Crane course'])
    expect((await combineProviders(emptyItemsProvider, certificatesProvider).overdue(query)).map((i) => i.daysLeft)).toEqual([-42, -12])
    expect(certificateHref('a/b')).toBe('/me/certificates/a%2Fb')
  })
})

describe('certificatesProvider while the Me lock is on (R2-07)', () => {
  afterEach(() => {
    resetLockStore()
  })

  it('shows preset names or "Document" instead of custom labels while Me is locked', async () => {
    const personId = (await seedPerson(db)).id
    await createCertificate(db, { personId, customType: 'Private clinic note', category: 'medical', expiryDate: '2026-12-20' })
    await createCertificate(db, { personId, typeKey: 'stcw_other', customType: 'Sample secret course', expiryDate: '2026-12-25' })
    await createCertificate(db, { personId, typeKey: 'medical', expiryDate: '2026-12-30' })
    const query = { db, today: TODAY, windowMonths: 3 }
    const titles = async () => (await certificatesProvider.expiringSoon(query)).map((i) => i.title)

    expect(await titles()).toEqual(['Private clinic note', 'Sample secret course', 'Medical certificate (PEME)'])
    lockStore.getState().lock('me')
    expect(await titles()).toEqual(['Custom document', 'Other training course', 'Medical certificate (PEME)'])
    lockStore.getState().unlock('me')
    expect(await titles()).toEqual(['Private clinic note', 'Sample secret course', 'Medical certificate (PEME)'])
  })

  it('redactCustom overrides the lock store and a caller label', async () => {
    const personId = (await seedPerson(db)).id
    await createCertificate(db, { personId, customType: 'Private clinic note', expiryDate: '2026-12-01' })
    const query = { db, today: TODAY, windowMonths: 3 }
    const redacted = createCertificatesProvider({ redactCustom: true, label: (c) => c.customType ?? '' })
    expect((await redacted.overdue(query)).map((i) => i.title)).toEqual(['Custom document'])
    lockStore.getState().lock('me')
    const shown = createCertificatesProvider({ redactCustom: () => false })
    expect((await shown.overdue(query)).map((i) => i.title)).toEqual(['Private clinic note'])
  })
})
