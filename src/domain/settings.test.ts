import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queuedReportCount, resetErrorReporting } from '@/data/platform/errorReporting'
import { ValidationError } from './errors'
import { SETTINGS, SETTING_KEYS, defaultSetting, isSettingKey, parseSetting, repairSetting, serializeSetting, settingSchemas, validateSetting } from './settings'

describe('settings defaults', () => {
  it('has a schema and a valid default for every §4.4 key', () => {
    expect([...SETTING_KEYS].sort()).toEqual(['alerts', 'backup', 'certificates', 'device', 'haptics', 'language', 'navigation', 'onboarding', 'planner', 'seaService', 'security', 'study', 'time', 'units'])
    for (const key of SETTING_KEYS) {
      expect(settingSchemas[key].safeParse(SETTINGS[key]).success, key).toBe(true)
    }
    expect(SETTINGS.units).toEqual({ distance: 'nm', depth: 'm', speed: 'kn', temperature: 'C', pressure: 'hPa' })
    expect(SETTINGS.alerts).toEqual({ monthsBefore: [6, 3, 1], onDay: true })
    expect(SETTINGS.backup).toEqual({ autoDaily: true, keep: 7, reminderDays: 7 })
  })

  it('Phase 2 keys: no sea-service target by default, 3rd Officer ranks count, alerts at 09:00', () => {
    expect(SETTINGS.seaService).toEqual({ targetMonths: null, countingRanks: ['Third Officer', '3rd Officer', '3/O'] })
    expect(SETTINGS.certificates).toEqual({ notifyHour: 9 })
    expect(validateSetting('seaService', { targetMonths: 12.5, countingRanks: ['3/O'] }).targetMonths).toBe(12.5)
    expect(() => validateSetting('seaService', { targetMonths: -1, countingRanks: [] })).toThrow(ValidationError)
    expect(() => validateSetting('seaService', { targetMonths: null, countingRanks: [''] })).toThrow(ValidationError)
    expect(() => validateSetting('certificates', { notifyHour: 24 })).toThrow(ValidationError)
    expect(() => validateSetting('certificates', { notifyHour: 8.5 })).toThrow(ValidationError)
    // A damaged stored value keeps its valid fields.
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect(parseSetting('seaService', JSON.stringify({ targetMonths: 'x', countingRanks: ['Third Mate'] }))).toEqual({ targetMonths: null, countingRanks: ['Third Mate'] })
  })

  it('defaultSetting returns a fresh copy', () => {
    const a = defaultSetting('alerts')
    a.monthsBefore.push(12)
    expect(defaultSetting('alerts').monthsBefore).toEqual([6, 3, 1])
  })

  it('isSettingKey guards against unknown keys', () => {
    expect(isSettingKey('language')).toBe(true)
    // Themes were removed on 24 Dec 2026 (one light look): a stored row is unknown now.
    expect(isSettingKey('theme')).toBe(false)
    expect(isSettingKey('toString')).toBe(false)
    expect(isSettingKey(42)).toBe(false)
  })
})

describe('parseSetting', () => {
  beforeEach(() => {
    resetErrorReporting()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('returns stored values when valid', () => {
    expect(parseSetting('language', '"fil"')).toBe('fil')
    expect(parseSetting('time', JSON.stringify({ display: 'zone', zoneOffsetMinutes: 480, use24h: false }))).toEqual({
      display: 'zone',
      zoneOffsetMinutes: 480,
      use24h: false,
    })
    expect(queuedReportCount()).toBe(0)
  })

  it('falls back to the default for missing or broken JSON and logs a warning', () => {
    expect(parseSetting('language', null)).toBe(SETTINGS.language)
    expect(parseSetting('language', undefined)).toBe(SETTINGS.language)
    expect(queuedReportCount()).toBe(0)
    expect(parseSetting('language', '{not json')).toBe(SETTINGS.language)
    expect(parseSetting('language', '"klingon"')).toBe(SETTINGS.language)
    expect(queuedReportCount()).toBe(2)
  })

  it('repairs object settings field by field', () => {
    const value = parseSetting('backup', JSON.stringify({ autoDaily: false, keep: 'seven', reminderDays: 14, lastAutoAt: 'yesterday', unknown: 1 }))
    expect(value).toEqual({ autoDaily: false, keep: 7, reminderDays: 14 })
    expect(queuedReportCount()).toBe(1)
    expect(parseSetting('security', '[1,2,3]')).toEqual(SETTINGS.security)
  })

  it('strips unknown fields from newer app versions without complaint', () => {
    const value = parseSetting('device', JSON.stringify({ id: 'abc', name: 'Tab', role: 'main', futureField: true }))
    expect(value).toEqual({ id: 'abc', name: 'Tab', role: 'main' })
    expect(queuedReportCount()).toBe(0)
  })

  it('never throws, whatever is stored', () => {
    for (const garbage of ['null', 'true', '42', '"\\u0000"', '[]', '{}', '{"monthsBefore":"x"}']) {
      expect(() => parseSetting('alerts', garbage)).not.toThrow()
    }
    expect(repairSetting('alerts', { monthsBefore: [1, 'x'], onDay: true }).value).toEqual(SETTINGS.alerts)
  })
})

describe('validateSetting / serializeSetting', () => {
  it('accepts valid values and strips unknown keys', () => {
    expect(validateSetting('language', 'fil')).toBe('fil')
    expect(JSON.parse(serializeSetting('time', { display: 'utc', zoneOffsetMinutes: 0, use24h: true }))).toEqual({
      display: 'utc',
      zoneOffsetMinutes: 0,
      use24h: true,
    })
  })

  it('throws ValidationError with readable issues', () => {
    expect(() => validateSetting('backup', { autoDaily: true, keep: 0, reminderDays: 7 })).toThrow(ValidationError)
    try {
      validateSetting('time', { display: 'zone', zoneOffsetMinutes: 99_999, use24h: true })
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError)
      expect((err as ValidationError).issues[0]).toMatch(/zoneOffsetMinutes/)
    }
    expect(() => validateSetting('alerts', { monthsBefore: [1, 2, 3, 4, 5, 6, 7], onDay: true })).toThrow(ValidationError)
  })
})

describe('settings removed with the Phase 3 ship features (schema v4)', () => {
  it('no longer knows shipAlerts or checklists', () => {
    expect(isSettingKey('shipAlerts')).toBe(false)
    expect(isSettingKey('checklists')).toBe(false)
    expect(SETTINGS).not.toHaveProperty('shipAlerts')
    expect(SETTINGS).not.toHaveProperty('checklists')
  })
})
