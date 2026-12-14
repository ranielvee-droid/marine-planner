import { describe, expect, it } from 'vitest'
import en from '@/i18n/locales/en/shipregister.json'
import { DEFAULT_CHECKLIST_TEMPLATES, getDefaultChecklistTemplate, isDefaultChecklistKey, localizedDefault } from './checklistTemplates'
import { allOkAnswers, answersToRecordItems, blankAnswers, checklistProgress, groupBySection, setAnswer } from './checklistRun'
import {
  LSA_DUE_KIND_INFO,
  LSA_PRESETS,
  SHIP_CERTIFICATE_PRESETS,
  dueKindExpires,
  dueLabel,
  getLsaPreset,
  getShipCertificatePreset,
  isLsaPresetKey,
  lsaPresetsByCategory,
  lsaTypeLabel,
  shipCertificateLabel,
} from './shipPresets'
import { LSA_DUE_KINDS } from './types'

const lookup = (key: string): string => {
  const path = key.replace(/^shipregister:/, '').split('.')
  let node: unknown = en
  for (const part of path) node = (node as Record<string, unknown> | undefined)?.[part]
  return typeof node === 'string' ? node : key
}

describe('LSA/FFA presets', () => {
  it('have unique stable keys, a label in English and only known due kinds; every default is marked verify', () => {
    const keys = LSA_PRESETS.map((p) => p.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const p of LSA_PRESETS) {
      expect(lookup(p.labelKey)).not.toBe(p.labelKey)
      for (const d of p.dues) {
        expect(LSA_DUE_KINDS).toContain(d.kind)
        expect(d.verify).toBe(true)
        expect(d.mode === 'interval' ? (d.intervalMonths ?? 0) > 0 : d.intervalMonths === null).toBe(true)
      }
    }
  })

  it('carry the brief’s default intervals', () => {
    const dues = (key: string) => getLsaPreset(key)?.dues.map((d) => [d.kind, d.mode, d.intervalMonths])
    expect(dues('liferaft')).toEqual([
      ['service', 'interval', 12],
      ['hru_expiry', 'interval', 24],
    ])
    expect(dues('epirb')).toEqual([
      ['battery_expiry', 'expiry', null],
      ['hru_expiry', 'interval', 24],
      ['annual_test', 'interval', 12],
      ['shore_maintenance', 'interval', 60],
    ])
    expect(dues('sart')).toEqual([['battery_expiry', 'expiry', null]])
    expect(dues('davit_falls')).toEqual([
      ['end_for_end', 'interval', 30],
      ['renewal', 'interval', 60],
      ['release_gear_test', 'interval', 60],
    ])
    expect(dues('portable_extinguisher')).toEqual([
      ['annual_inspection', 'interval', 12],
      ['hydrostatic_test', 'expiry', null],
    ])
    for (const key of ['scba_cylinder', 'eebd']) expect(dues(key)).toEqual([['hydrostatic_test', 'expiry', null]])
    for (const key of ['rocket_parachute_flare', 'hand_flare', 'buoyant_smoke_signal', 'line_throwing_appliance', 'lifebuoy_smoke_signal']) expect(dues(key)).toEqual([['expiry', 'expiry', null]])
    for (const key of ['fixed_co2', 'fixed_other']) expect(dues(key)).toEqual([['service', 'interval', 12]])
    for (const key of ['lifejacket', 'immersion_suit', 'tpa', 'lifebuoy']) expect(getLsaPreset(key)).toMatchObject({ countByLocation: true, dues: [] })
    for (const key of ['firemans_outfit', 'fire_hose', 'nozzle', 'intl_shore_connection']) expect(getLsaPreset(key)?.category).toBe('ffa')
  })

  it('split into LSA and FFA, and only expiry, HRU and battery dates "expire"', () => {
    expect(lsaPresetsByCategory('lsa').length + lsaPresetsByCategory('ffa').length).toBe(LSA_PRESETS.length)
    expect(LSA_DUE_KIND_INFO.filter((k) => k.expires).map((k) => k.key)).toEqual(['hru_expiry', 'battery_expiry', 'expiry'])
    expect(dueKindExpires('hydrostatic_test')).toBe(false)
    expect(dueKindExpires('nonsense')).toBe(false)
    expect(isLsaPresetKey('liferaft')).toBe(true)
    expect(isLsaPresetKey('__proto__')).toBe(false)
  })

  it('labels: custom text wins, else the preset, else a generic word', () => {
    expect(lsaTypeLabel({ typeKey: 'epirb', customType: null }, lookup)).toBe('EPIRB')
    expect(lsaTypeLabel({ typeKey: 'epirb', customType: '  Spare EPIRB ' }, lookup)).toBe('Spare EPIRB')
    expect(lsaTypeLabel({ typeKey: 'gone', customType: null }, lookup)).toBe('Equipment')
    expect(dueLabel({ kind: 'end_for_end' }, lookup)).toBe('Turn end for end')
    expect(dueLabel({ kind: 'custom', customLabel: 'Load test' }, lookup)).toBe('Load test')
  })
})

describe('ship certificate presets', () => {
  it('include the owner’s list with labels, survey defaults and the verify mark', () => {
    for (const key of ['safety_construction', 'safety_equipment', 'safety_radio', 'load_line', 'iopp', 'ispp', 'iapp', 'ism_smc', 'ism_doc_copy', 'issc', 'mlc', 'tonnage', 'registry', 'safe_manning']) {
      expect(getShipCertificatePreset(key)).not.toBeNull()
    }
    for (const p of SHIP_CERTIFICATE_PRESETS) {
      expect(p.verify).toBe(true)
      expect(lookup(p.labelKey)).not.toBe(p.labelKey)
      expect(p.intermediateYear === null).toBe(p.surveyMode !== 'annual_intermediate')
    }
    expect(shipCertificateLabel({ typeKey: 'safety_equipment', customName: null }, lookup)).toBe('Safety Equipment')
    expect(shipCertificateLabel({ typeKey: null, customName: 'Garbage plan approval' }, lookup)).toBe('Garbage plan approval')
  })

  it('never contain the banned joiner or words in English strings', () => {
    const text = JSON.stringify(en)
    expect(text).not.toMatch(/ · /)
    expect(text).not.toMatch(/\b(quiet|real)\b/i)
  })
})

describe('default checklists', () => {
  it('are the four templates, 8–15 plain lines each, with sections and the verify mark', () => {
    expect(DEFAULT_CHECKLIST_TEMPLATES.map((t) => [t.key, t.kind, t.frequency])).toEqual([
      ['lsa_weekly', 'lsa', 'weekly'],
      ['lsa_monthly', 'lsa', 'monthly'],
      ['ffa_weekly', 'ffa', 'weekly'],
      ['ffa_monthly', 'ffa', 'monthly'],
    ])
    for (const t of DEFAULT_CHECKLIST_TEMPLATES) {
      expect(t.verify).toBe(true)
      expect(t.items.length).toBeGreaterThanOrEqual(8)
      expect(t.items.length).toBeLessThanOrEqual(15)
      expect(t.items.every((i) => i.text.length > 20 && i.section !== null)).toBe(true)
      expect(new Set(t.items.map((i) => i.section)).size).toBeGreaterThanOrEqual(3)
      for (const i of t.items) if (i.linkedTypeKey) expect(isLsaPresetKey(i.linkedTypeKey)).toBe(true)
    }
    expect(getDefaultChecklistTemplate('ffa_monthly')?.title).toBe('Monthly FFA inspection')
    expect(isDefaultChecklistKey('lsa_daily')).toBe(false)
  })

  it('localise through t, falling back to English for missing keys', () => {
    expect(localizedDefault('shipregister:x.y', 'English', () => 'Tagalog')).toBe('Tagalog')
    expect(localizedDefault('shipregister:x.y', 'English', (k) => k)).toBe('English')
    expect(localizedDefault('shipregister:x.y', 'English', () => 'x.y')).toBe('English')
    expect(localizedDefault('shipregister:x.y', 'English')).toBe('English')
  })
})

describe('running a checklist', () => {
  const lines = [
    { id: 'a', text: 'Line A', section: 'One' },
    { id: 'b', text: 'Line B', section: 'One' },
    { id: 'c', text: 'Line C', section: 'Two' },
  ]

  it('"All OK" then the exceptions, with progress counts', () => {
    const blank = blankAnswers(lines)
    expect(checklistProgress(blank)).toMatchObject({ done: 0, total: 3, complete: false, fraction: 0 })
    let answers = setAnswer(blank, 1, { result: 'defect', note: 'Broken', lsaItemId: 'x', defectDescription: 'Broken latch' })
    expect(checklistProgress(answers)).toMatchObject({ done: 1, defect: 1 })
    answers = allOkAnswers(lines, answers)
    expect(answers.map((a) => a.result)).toEqual(['ok', 'defect', 'ok'])
    expect(checklistProgress(answers)).toEqual({ done: 3, total: 3, ok: 2, defect: 1, na: 0, complete: true, fraction: 1 })
    expect(answersToRecordItems(answers)[1]).toEqual({ templateItemId: 'b', text: 'Line B', result: 'defect', note: 'Broken', lsaItemId: 'x', defectDescription: 'Broken latch' })
    // Changing a defect back to OK drops its defect fields.
    expect(setAnswer(answers, 1, { result: 'ok' })[1]).not.toHaveProperty('lsaItemId')
  })

  it('refuses to save with unanswered lines, and groups lines by section', () => {
    expect(() => answersToRecordItems(blankAnswers(lines))).toThrow(/not answered/)
    expect(groupBySection(lines).map((g) => [g.section, g.lines.map((l) => l.index)])).toEqual([
      ['One', [0, 1]],
      ['Two', [2]],
    ])
    expect(groupBySection([{ section: null }, { section: '' }]).length).toBe(1)
  })
})
