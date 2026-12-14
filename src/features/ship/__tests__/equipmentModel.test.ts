import { beforeAll, describe, expect, it } from 'vitest'

import type { LsaItemWithDues } from '@/data/repositories'
import { DEFAULT_SHIP_DUE_SOON } from '@/domain/shipDue'
import type { LsaDue, LsaItem } from '@/domain/types'
import { i18n, initI18n } from '@/i18n'

import { DEFAULT_FILTERS, applyFilters, filtersFromSearch, filtersToSearch, listSections, registerSummary, statusCounts, toEntries } from '../equipment/model'
import { dueLine } from '../register/labels'

const TODAY = '2026-12-14'
const t = (key: string, o?: Record<string, unknown>): string => i18n.t(key, o ?? {})

let n = 0
function item(over: Partial<LsaItem> = {}): LsaItem {
  n += 1
  return { id: `i${n}`, shipId: 's', category: 'lsa', typeKey: 'liferaft', customType: null, location: 'Boat deck, port', quantity: 1, serialNumber: null, makeModel: null, manufactureDate: null, statusOverride: 'none', notes: null, createdAt: 't', updatedAt: 't', ...over }
}
function due(itemId: string, over: Partial<LsaDue> = {}): LsaDue {
  n += 1
  return { id: `d${n}`, shipId: 's', itemId, kind: 'service', customLabel: null, mode: 'interval', intervalMonths: 12, lastDoneDate: '2026-06-01', expiryDate: null, overrideNextDue: null, position: 0, notes: null, createdAt: 't', updatedAt: 't', ...over }
}
function entry(itemOver: Partial<LsaItem>, dues: Array<Partial<LsaDue>> = []): LsaItemWithDues {
  const it = item(itemOver)
  return { item: it, dues: dues.map((d) => due(it.id, d)) }
}

beforeAll(async () => {
  await initI18n('en')
})

function register(): LsaItemWithDues[] {
  return [
    entry({ location: 'Boat deck, port' }, [{ lastDoneDate: '2025-11-01' }]), // overdue
    entry({ typeKey: 'hand_flare', location: 'Lifeboat, port', quantity: 6 }, [{ kind: 'expiry', mode: 'expiry', expiryDate: '2026-12-01' }]), // expired
    entry({ typeKey: 'epirb', location: 'Bridge' }, [{ kind: 'battery_expiry', mode: 'expiry', expiryDate: '2027-02-01' }]), // due soon (long window)
    entry({ location: 'Boat deck, starboard' }, [{ lastDoneDate: '2026-06-01' }]), // OK under the ship rule
    entry({ typeKey: 'lifejacket', location: 'Bridge', quantity: 6 }),
    entry({ typeKey: 'lifejacket', location: 'Accommodation', quantity: 24 }),
    entry({ typeKey: 'portable_extinguisher', category: 'ffa', location: 'Galley', statusOverride: 'out_of_service' }, [{ kind: 'annual_inspection', lastDoneDate: '2025-12-20' }]),
  ]
}

describe('equipment register model', () => {
  it('puts "Needs attention" first (worst first), then LSA and FFA by location', () => {
    const entries = toEntries(register(), TODAY, DEFAULT_SHIP_DUE_SOON, t)
    const sections = listSections(entries)
    expect(sections.map((s) => s.key)).toEqual(['attention', 'lsa', 'ffa'])
    expect(sections[0]?.entries.map((e) => [e.label, e.status.status])).toEqual([
      ['Liferaft', 'overdue'],
      ['Hand flare', 'expired'],
      ['EPIRB', 'due_soon'],
    ])
    expect(sections[1]?.groups.map((g) => g.location)).toEqual(['Accommodation', 'Boat deck, starboard', 'Bridge'])
    // The flagged extinguisher is not "attention": it sits in FFA with its flag.
    expect(sections[2]?.entries.map((e) => [e.label, e.status.flag])).toEqual([['Portable extinguisher', 'out_of_service']])
  })

  it('totals counted types across locations', () => {
    const entries = toEntries(register(), TODAY, DEFAULT_SHIP_DUE_SOON, t)
    const jackets = entries.filter((e) => e.item.typeKey === 'lifejacket')
    expect(jackets.every((e) => e.counted && e.typeTotal?.total === 30 && e.typeTotal.locations === 2)).toBe(true)
    expect(entries.find((e) => e.item.typeKey === 'hand_flare')?.typeTotal).toBeNull()
  })

  it('filters by status (expired counts as overdue), category, location, type and search, with counts', () => {
    const entries = toEntries(register(), TODAY, DEFAULT_SHIP_DUE_SOON, t)
    const overdue = applyFilters(entries, { ...DEFAULT_FILTERS, statuses: ['overdue'] })
    expect(overdue.map((e) => e.label)).toEqual(['Liferaft', 'Hand flare'])
    expect(statusCounts(entries, DEFAULT_FILTERS)).toEqual({ overdue: 2, due_soon: 2, ok: 1, no_date: 2, flagged: 1 })
    expect(applyFilters(entries, { ...DEFAULT_FILTERS, category: 'ffa' })).toHaveLength(1)
    expect(applyFilters(entries, { ...DEFAULT_FILTERS, locations: ['Bridge'] }).map((e) => e.label)).toEqual(['EPIRB', 'Lifejacket'])
    expect(applyFilters(entries, { ...DEFAULT_FILTERS, types: ['lifejacket'] })).toHaveLength(2)
    expect(applyFilters(entries, { ...DEFAULT_FILTERS, query: 'galley' })).toHaveLength(1)
    expect(applyFilters(entries, { ...DEFAULT_FILTERS, statuses: ['flagged'] }).map((e) => e.item.location)).toEqual(['Galley'])
  })

  it('keeps the filters in the URL', () => {
    const filters = { statuses: ['overdue' as const, 'due_soon' as const], category: 'lsa' as const, locations: ['Bridge', 'Boat deck, port'], types: ['epirb'], query: 'raft' }
    const params = filtersToSearch(filters, new URLSearchParams('seed=demo'))
    expect(params.get('seed')).toBe('demo')
    expect(filtersFromSearch(params)).toEqual(filters)
    expect(filtersFromSearch(new URLSearchParams('status=nonsense,ok&cat=x'))).toEqual({ ...DEFAULT_FILTERS, statuses: ['ok'] })
  })

  it('summarises the register for the hub', () => {
    const summary = registerSummary(toEntries(register(), TODAY, DEFAULT_SHIP_DUE_SOON, t))
    expect(summary).toMatchObject({ overdue: 2, dueSoon: 1, flagged: 1, total: 7 })
    expect(summary.worst?.label).toBe('Liferaft')
  })

  it('writes the row line: "Service due …", "Battery expires …", "Expired …"', () => {
    const fmt = (ymd: string): string => ymd
    expect(dueLine({ kind: 'service', customLabel: null }, { nextDue: '2027-01-02', daysLeft: 19, expires: false }, t, fmt)).toBe('Service due 2027-01-02')
    expect(dueLine({ kind: 'battery_expiry', customLabel: null }, { nextDue: '2027-03-01', daysLeft: 77, expires: true }, t, fmt)).toBe('Battery expires 2027-03-01')
    expect(dueLine({ kind: 'expiry', customLabel: null }, { nextDue: '2026-12-01', daysLeft: -13, expires: true }, t, fmt)).toBe('Expiry date 2026-12-01')
    expect(dueLine({ kind: 'annual_test', customLabel: null }, { nextDue: null, daysLeft: null, expires: false }, t, fmt)).toBe('Annual test: no date entered')
    expect(dueLine({ kind: 'annual_test', customLabel: null }, { nextDue: '2027-03-14', daysLeft: 90, expires: false }, t, fmt, true)).toBe('Due 2027-03-14')
  })
})
