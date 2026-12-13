import { describe, expect, it } from 'vitest'

import {
  blocksFor,
  callSignProblem,
  defaultDraft,
  derivedSignOff,
  firstInvalidStep,
  formatMinuteOfDay,
  imoProblem,
  maskYmdInput,
  mmsiProblem,
  nudgeBlock,
  parseMonths,
  plannedSignOff,
  repairDraft,
  validateContract,
  validateShip,
  validateStep,
  validateWatch,
  type OnboardingDraft,
} from '../model'

const contract = (patch: Partial<OnboardingDraft['contract']>): OnboardingDraft['contract'] => ({ signOnDate: '', months: '', plannedOverride: null, ...patch })

describe('ship validation', () => {
  it('accepts a blank IMO and a valid one, with or without the IMO prefix', () => {
    expect(imoProblem('')).toBeNull()
    expect(imoProblem('9074729')).toBeNull()
    expect(imoProblem('IMO 9074729')).toBeNull()
  })

  it('names the IMO check-digit failure separately from a wrong length', () => {
    expect(imoProblem('9074728')).toBe('imoCheck')
    expect(imoProblem('12345')).toBe('imoFormat')
    expect(imoProblem('90747290')).toBe('imoFormat')
    // A leading zero is never issued.
    expect(imoProblem('0000000')).toBe('imoCheck')
  })

  it('validates the MMSI as exactly nine digits (spaces ignored, blank allowed)', () => {
    expect(mmsiProblem('')).toBeNull()
    expect(mmsiProblem('123 456 789')).toBeNull()
    expect(mmsiProblem('12345678')).toBe('mmsiFormat')
    expect(mmsiProblem('1234567890')).toBe('mmsiFormat')
    expect(mmsiProblem('12345678A')).toBe('mmsiFormat')
  })

  it('normalises the call sign before checking it', () => {
    expect(callSignProblem(' 9v 1234 ')).toBeNull()
    expect(callSignProblem('X')).toBe('callSignFormat')
    expect(callSignProblem('AB-12')).toBe('callSignFormat')
  })

  it('requires only the ship name', () => {
    const ship = defaultDraft().ship
    expect(validateShip(ship)).toEqual({ name: 'shipNameRequired' })
    expect(validateShip({ ...ship, name: '  ' })).toEqual({ name: 'shipNameRequired' })
    expect(validateShip({ ...ship, name: 'MV Test', imo: '9074728', mmsi: '1' })).toEqual({ imo: 'imoCheck', mmsi: 'mmsiFormat' })
    expect(validateShip({ ...ship, name: 'MV Test' })).toEqual({})
  })
})

describe('contract', () => {
  it('accepts contract lengths of 1 to 12 whole months only', () => {
    expect(parseMonths('')).toBeNull()
    expect(parseMonths('1')).toBe(1)
    expect(parseMonths('12')).toBe(12)
    expect(parseMonths('0')).toBeNaN()
    expect(parseMonths('13')).toBeNaN()
    expect(parseMonths('6.5')).toBeNaN()
    expect(parseMonths('six')).toBeNaN()
    expect(validateContract(contract({ months: '13' }))).toEqual({ months: 'monthsRange' })
    expect(validateContract(contract({ months: '9' }))).toEqual({})
  })

  it('derives the planned sign-off from sign-on + months, clamping to the month end', () => {
    expect(derivedSignOff(contract({ signOnDate: '2026-12-01', months: '9' }))).toBe('2027-09-01')
    expect(derivedSignOff(contract({ signOnDate: '2027-01-31', months: '1' }))).toBe('2027-02-28')
    expect(derivedSignOff(contract({ signOnDate: '2026-12-01', months: '' }))).toBeNull()
    expect(derivedSignOff(contract({ signOnDate: '2026-13-01', months: '6' }))).toBeNull()
  })

  it('lets a hand-set sign-off date win over the derived one', () => {
    expect(plannedSignOff(contract({ signOnDate: '2026-12-01', months: '6', plannedOverride: '2027-07-15' }))).toBe('2027-07-15')
    // Override switched on but left empty: the derived date still applies.
    expect(plannedSignOff(contract({ signOnDate: '2026-12-01', months: '6', plannedOverride: '' }))).toBe('2027-06-01')
    expect(plannedSignOff(contract({ signOnDate: '2026-12-01', months: '6', plannedOverride: '2027-02' }))).toBeNull()
  })

  it('rejects invalid dates and a sign-off before sign-on', () => {
    expect(validateContract(contract({ signOnDate: '2026-02-30' }))).toEqual({ signOnDate: 'dateFormat' })
    expect(validateContract(contract({ signOnDate: '2026-12-01', plannedOverride: '2026-11-30' }))).toEqual({ plannedOverride: 'signOffBeforeSignOn' })
    expect(validateContract(contract({ signOnDate: '2026-12-01', plannedOverride: '2027-1' }))).toEqual({ plannedOverride: 'dateFormat' })
  })

  it('formats digits typed into a date field as YYYY-MM-DD', () => {
    expect(maskYmdInput('2026')).toBe('2026')
    expect(maskYmdInput('20261')).toBe('2026-1')
    expect(maskYmdInput('202612')).toBe('2026-12')
    expect(maskYmdInput('2026121')).toBe('2026-12-1')
    expect(maskYmdInput('2026-12-15')).toBe('2026-12-15')
    expect(maskYmdInput('202612159999')).toBe('2026-12-15')
  })
})

describe('watch schedule', () => {
  it('maps each preset to its two daily blocks', () => {
    expect(blocksFor('4-8', null)).toEqual([
      { startMin: 240, endMin: 480 },
      { startMin: 960, endMin: 1200 },
    ])
    expect(blocksFor('8-12', null)).toEqual([
      { startMin: 480, endMin: 720 },
      { startMin: 1200, endMin: 1440 },
    ])
    expect(blocksFor('12-4', null)).toEqual([
      { startMin: 0, endMin: 240 },
      { startMin: 720, endMin: 960 },
    ])
    expect(blocksFor('none', null)).toEqual([])
  })

  it('starts custom hours from the previous blocks, else from the 4-8 hours', () => {
    const previous = blocksFor('12-4', null)
    expect(blocksFor('custom', previous)).toEqual(previous)
    expect(blocksFor('custom', previous)).not.toBe(previous)
    expect(blocksFor('custom', null)).toEqual(blocksFor('4-8', null))
  })

  it('moves custom block edges in 30-minute steps inside the day', () => {
    const block = { startMin: 240, endMin: 480 }
    expect(nudgeBlock(block, 'start', -30)).toEqual({ startMin: 210, endMin: 480 })
    expect(nudgeBlock(block, 'end', 30)).toEqual({ startMin: 240, endMin: 510 })
    expect(nudgeBlock({ startMin: 0, endMin: 60 }, 'start', -30)).toEqual({ startMin: 0, endMin: 60 })
    expect(nudgeBlock({ startMin: 1380, endMin: 1440 }, 'end', 30)).toEqual({ startMin: 1380, endMin: 1440 })
    // Never shorter than one step.
    expect(nudgeBlock({ startMin: 240, endMin: 270 }, 'start', 30)).toEqual({ startMin: 240, endMin: 270 })
  })

  it('flags overlapping or off-grid custom blocks', () => {
    expect(validateWatch({ pattern: 'custom', blocks: [{ startMin: 240, endMin: 480 }, { startMin: 450, endMin: 600 }] })).toBe('blockOverlap')
    expect(validateWatch({ pattern: 'custom', blocks: [{ startMin: 245, endMin: 480 }, { startMin: 960, endMin: 1200 }] })).toBe('blockGrid')
    expect(validateWatch({ pattern: 'custom', blocks: [{ startMin: 480, endMin: 240 }] })).toBe('blockOrder')
    expect(validateWatch({ pattern: 'custom', blocks: blocksFor('4-8', null) })).toBeNull()
    expect(validateWatch({ pattern: 'none', blocks: [] })).toBeNull()
  })

  it('prints minutes of the day on a 24-hour clock', () => {
    expect(formatMinuteOfDay(0)).toBe('00:00')
    expect(formatMinuteOfDay(90)).toBe('01:30')
    expect(formatMinuteOfDay(1440)).toBe('24:00')
  })
})

describe('draft', () => {
  it('repairs anything stored into a usable draft', () => {
    expect(repairDraft(null)).toEqual(defaultDraft())
    expect(repairDraft('nonsense')).toEqual(defaultDraft())
    const repaired = repairDraft({ step: 'ship', furthest: 2, ship: { name: 'MV Kept', shipType: 'Spaceship' }, watch: { pattern: 'bogus' }, backup: { reminderDays: 5 } })
    expect(repaired.step).toBe('ship')
    expect(repaired.ship.name).toBe('MV Kept')
    expect(repaired.ship.shipType).toBe('')
    expect(repaired.watch).toEqual({ pattern: '4-8', blocks: blocksFor('4-8', null) })
    expect(repaired.backup.reminderDays).toBe(7)
  })

  it('keeps watch blocks consistent with the stored pattern', () => {
    // A preset with a stale or empty block list gets its own hours back.
    expect(repairDraft({ watch: { pattern: '8-12', blocks: [] } }).watch.blocks).toEqual(blocksFor('8-12', null))
    expect(repairDraft({ watch: { pattern: '12-4', blocks: [{ startMin: 60, endMin: 120 }] } }).watch.blocks).toEqual(blocksFor('12-4', null))
    expect(repairDraft({ watch: { pattern: 'none', blocks: blocksFor('4-8', null) } }).watch.blocks).toEqual([])
    // Custom keeps a stored pair, and starts from the default when the stored list is unusable.
    const pair = [{ startMin: 0, endMin: 240 }, { startMin: 720, endMin: 960 }]
    expect(repairDraft({ watch: { pattern: 'custom', blocks: pair } }).watch.blocks).toEqual(pair)
    expect(repairDraft({ watch: { pattern: 'custom', blocks: [{ startMin: -30, endMin: 60 }] } }).watch.blocks).toEqual(blocksFor('custom', null))
    expect(repairDraft({ watch: { pattern: 'custom', blocks: [{ startMin: 0, endMin: 60 }] } }).watch.blocks).toHaveLength(2)
  })

  it('never resumes at a step beyond the furthest reached', () => {
    expect(repairDraft({ step: 'backup', furthest: 3 }).step).toBe('contract')
    expect(repairDraft({ step: 'backup', furthest: 99 }).furthest).toBe(7)
  })

  it('reports the first step that blocks finishing', () => {
    const draft = defaultDraft()
    expect(firstInvalidStep(draft)).toBe('ship')
    expect(validateStep('welcome', draft)).toEqual({})
    expect(firstInvalidStep({ ...draft, ship: { ...draft.ship, name: 'MV Test' } })).toBeNull()
  })
})
