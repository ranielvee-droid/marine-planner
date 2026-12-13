import { describe, expect, it } from 'vitest'
import en from '@/i18n/locales/en/certificates.json'
import fil from '@/i18n/locales/fil/certificates.json'
import { CERTIFICATE_CATEGORIES } from './types'
import {
  CERTIFICATE_PRESETS,
  categoryLabelKey,
  certificateTypeLabel,
  followsSixMonthRule,
  getCertificatePreset,
  isCertificatePresetKey,
  isCourseType,
  presetsByCategory,
} from './certificatePresets'

function lookup(tree: unknown, key: string): unknown {
  const [ns, path] = key.split(':') as [string, string]
  expect(ns).toBe('certificates')
  return path.split('.').reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined), tree)
}

describe('certificate presets', () => {
  it('has unique, stable lower_snake keys and covers every category except "other"', () => {
    const keys = CERTIFICATE_PRESETS.map((p) => p.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const key of keys) expect(key).toMatch(/^[a-z][a-z0-9_]{0,63}$/)
    for (const category of CERTIFICATE_CATEGORIES.filter((c) => c !== 'other')) expect(presetsByCategory(category).length).toBeGreaterThan(0)
    // The brief's list (stable keys the database stores).
    expect(keys).toEqual(
      expect.arrayContaining(['passport', 'sirb', 'sid', 'visa_us_c1d', 'visa_schengen', 'coc', 'coe', 'gmdss_goc', 'ecdis_generic', 'bt', 'pscrb', 'aff', 'mefa', 'meca', 'sso', 'sdsd', 'radar_arpa', 'brm', 'btm', 'erm', 'medical', 'yellow_fever', 'drug_alcohol_test', 'company_training', 'familiarisation', 'contract']),
    )
  })

  it('has a short English label for every preset and category; Filipino labels are a subset', () => {
    for (const preset of CERTIFICATE_PRESETS) {
      const label = lookup(en, preset.labelKey)
      expect(typeof label, preset.key).toBe('string')
      expect((label as string).length).toBeLessThanOrEqual(48)
    }
    for (const category of CERTIFICATE_CATEGORIES) expect(typeof lookup(en, categoryLabelKey(category))).toBe('string')
    expect(Object.keys(fil.status)).toEqual(expect.arrayContaining(['valid', 'expired']))
  })

  it('flags the 6-month rule on the passport and visas only, and courses', () => {
    const six = CERTIFICATE_PRESETS.filter((p) => p.sixMonthRule).map((p) => p.key)
    expect(six.sort()).toEqual(['passport', 'visa_other', 'visa_schengen', 'visa_us_c1d'])
    expect(getCertificatePreset('bt')?.isCourse).toBe(true)
    expect(getCertificatePreset('passport')?.isCourse).toBe(false)
    expect(isCourseType({ typeKey: null, category: 'stcw' })).toBe(true)
    expect(isCourseType({ typeKey: null, category: 'medical' })).toBe(false)
    expect(followsSixMonthRule({ typeKey: 'sirb', customType: 'passport', category: 'identity' })).toBe(false)
  })

  it('looks presets up safely', () => {
    expect(getCertificatePreset('passport')?.category).toBe('identity')
    expect(getCertificatePreset('nope')).toBeNull()
    expect(getCertificatePreset(null)).toBeNull()
    expect(isCertificatePresetKey('toString')).toBe(false)
    expect(isCertificatePresetKey('__proto__')).toBe(false)
  })

  it('labels: custom text wins, then the preset, then "Document"', () => {
    const t = (key: string): string => `[${key}]`
    expect(certificateTypeLabel({ typeKey: 'passport', customType: null }, t)).toBe('[certificates:types.passport]')
    expect(certificateTypeLabel({ typeKey: 'stcw_other', customType: '  Ship handling  ' }, t)).toBe('Ship handling')
    expect(certificateTypeLabel({ typeKey: null, customType: '' }, t)).toBe('[certificates:types.unknown]')
  })
})
