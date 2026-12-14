import { describe, expect, it } from 'vitest'

import { DEFAULT_SHIP_DUE_SOON } from '@/domain/shipDue'
import type { ShipCertificate } from '@/domain/types'

import { explainStatus, groupEntries, statusChip, summaryCounts, toEntry, windowChip, windowLine } from '../model'

const TODAY = '2026-12-14'
const ALERTS = DEFAULT_SHIP_DUE_SOON
const t = (key: string, o?: Record<string, unknown>) => (o ? `${key}|${JSON.stringify(o)}` : key)

function cert(id: string, patch: Partial<ShipCertificate>): ShipCertificate {
  return {
    id,
    shipId: 's',
    typeKey: 'safety_equipment',
    customName: null,
    number: 'X',
    issuingAuthority: null,
    issueDate: '2024-12-15',
    expiryDate: '2029-12-14',
    noExpiry: false,
    surveyMode: 'none',
    intermediateYear: null,
    windowOverrides: {},
    notes: null,
    createdAt: '',
    updatedAt: '',
    ...patch,
  }
}

describe('"Needs attention" grouping', () => {
  it('lists expired, expiring and open survey windows first, expired before expiring', () => {
    const entries = [
      cert('valid', { surveyMode: 'none' }),
      cert('window', { surveyMode: 'annual', issueDate: '2024-03-14', expiryDate: '2029-03-14' }),
      cert('expiring', { expiryDate: '2027-01-28' }),
      cert('expired', { expiryDate: '2026-12-01' }),
      cert('noexpiry', { typeKey: 'tonnage', noExpiry: true, expiryDate: null }),
    ].map((c) => toEntry(c, TODAY, ALERTS, (k) => k))
    const { attention, rest } = groupEntries(entries)
    expect(attention.map((e) => e.cert.id)).toEqual(['expired', 'expiring', 'window'])
    expect(rest.map((e) => e.cert.id)).toEqual(['valid', 'noexpiry'])
    expect(summaryCounts(entries)).toEqual({ expired: 1, expiring: 1, windowsOpen: 1, total: 5 })
  })

  it('names the window a row talks about: open now, else the next to open', () => {
    const open = toEntry(cert('a', { surveyMode: 'annual', issueDate: '2024-03-14', expiryDate: '2029-03-14' }), TODAY, ALERTS, (k) => k)
    expect(open.window?.status).toBe('open')
    expect(windowLine(open.window!)).toEqual({ key: 'ship-checks:certs.window.open.annual', date: open.window!.closes })
    const later = toEntry(cert('b', { surveyMode: 'annual_intermediate', intermediateYear: 2, issueDate: '2026-06-01', expiryDate: '2031-06-01' }), TODAY, ALERTS, (k) => k)
    expect(later.window?.status).toBe('upcoming')
    expect(later.attention).toBe(false)
  })
})

describe('the ship due-soon rule (lead decision 9)', () => {
  it('reads "Expiring soon" from 3 months before expiry, not from the personal 6-month window', () => {
    expect(toEntry(cert('a', { expiryDate: '2027-04-14' }), TODAY, ALERTS, (k) => k).status.status).toBe('valid')
    expect(toEntry(cert('b', { expiryDate: '2027-03-14' }), TODAY, ALERTS, (k) => k).status.status).toBe('expiring_soon')
    expect(toEntry(cert('c', { expiryDate: '2027-04-14' }), TODAY, { shortIntervalMonths: 1, longMonths: 6 }, (k) => k).status.status).toBe('expiring_soon')
  })
})

describe('status words', () => {
  it('uses the document words, and "No date" (neutral) without an expiry date', () => {
    const expired = toEntry(cert('x', { expiryDate: '2026-12-01' }), TODAY, ALERTS, (k) => k)
    expect(statusChip(expired.status, t)).toEqual({ kind: 'overdue', label: 'shipregister:certStatus.expired' })
    const undated = toEntry(cert('y', { expiryDate: null }), TODAY, ALERTS, (k) => k)
    expect(statusChip(undated.status, t)).toEqual({ kind: 'neutral', label: 'ship-checks:certs.status.noDate' })
    expect(undated.attention).toBe(true)
    expect(explainStatus(expired.status, t, (d) => d)).toBe('ship-checks:certs.explain.expired|{"date":"2026-12-01","count":13}')
  })

  it('marks windows open (due), missed (overdue), done (OK) and upcoming (neutral)', () => {
    const base = { index: 1, anniversary: '', opens: '', closes: '', intermediate: false, doneDate: null, daysToOpen: 0, daysToClose: 0, overridden: false }
    expect(windowChip({ ...base, status: 'open' }, t).kind).toBe('due')
    expect(windowChip({ ...base, status: 'missed' }, t).kind).toBe('overdue')
    expect(windowChip({ ...base, status: 'done' }, t).kind).toBe('ok')
    expect(windowChip({ ...base, status: 'upcoming' }, t).kind).toBe('neutral')
  })
})
