import { renderHook } from '@testing-library/react'
import { beforeAll, describe, expect, it } from 'vitest'

import en from './locales/en/common.json'
import fil from './locales/fil/common.json'
import {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  buildResources,
  changeLanguage,
  currentLanguage,
  i18n,
  initI18n,
  isSupportedLanguage,
  mirrorFeatureNamespaces,
  namespaces,
  normalizeLanguage,
  resources,
  useT,
} from './index'

const REQUIRED_EN_KEYS = [
  'app.name',
  'app.tagline',
  ...['save', 'cancel', 'back', 'next', 'done', 'skip', 'retry', 'delete', 'close', 'continue', 'edit', 'add', 'copy', 'share'].map(
    (k) => `actions.${k}`,
  ),
  ...['ok', 'dueSoon', 'overdue', 'info'].map((k) => `status.${k}`),
  ...['day', 'dark', 'nightRed', 'themeToggleLabel'].map((k) => `theme.${k}`),
  ...['home', 'planner', 'navigation', 'ship', 'me'].map((k) => `nav.${k}`),
  'offline.badge',
  'disclaimer.crossCheck',
  ...['saving', 'saved', 'notSaved', 'retry'].map((k) => `autosave.${k}`),
  'errors.generic',
  ...['distance', 'depth', 'speed', 'temperature', 'pressure', 'nm', 'm', 'kn', 'celsius', 'hPa'].map((k) => `units.${k}`),
  'time.utc',
  'time.shipTime',
  'yes',
  'no',
  'loading',
  'emptyGeneric',
]

function flattenKeys(tree: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return typeof value === 'object' && value !== null ? flattenKeys(value as Record<string, unknown>, path) : [path]
  })
}

beforeAll(async () => {
  await initI18n('en')
})

describe('language helpers', () => {
  it('lists English and Filipino, matching the locale folders', () => {
    expect(SUPPORTED_LANGUAGES.map((l) => l.code)).toEqual(['en', 'fil'])
    expect(Object.keys(resources).sort()).toEqual(['en', 'fil'])
    expect(DEFAULT_LANGUAGE).toBe('en')
    expect(namespaces).toContain('common')
  })

  it('normalises codes with fallback to English', () => {
    expect(normalizeLanguage('fil')).toBe('fil')
    expect(normalizeLanguage('fil-PH')).toBe('fil')
    expect(normalizeLanguage('EN')).toBe('en')
    expect(normalizeLanguage('en_GB')).toBe('en')
    expect(normalizeLanguage('de')).toBe('en')
    expect(normalizeLanguage(null)).toBe('en')
    expect(normalizeLanguage('')).toBe('en')
    expect(isSupportedLanguage('fil')).toBe(true)
    expect(isSupportedLanguage('tl')).toBe(false)
    expect(isSupportedLanguage(42)).toBe(false)
  })

  it('builds resources from glob paths (folder = language, file = namespace)', () => {
    const built = buildResources({
      './locales/en/common.json': { default: { a: '1' } },
      './locales/en/settings.json': { default: { b: '2' } },
      './locales/fil/common.json': { default: { a: 'isa' } },
      './locales/readme.txt': { default: {} },
    })
    expect(built).toEqual({ en: { common: { a: '1' }, settings: { b: '2' } }, fil: { common: { a: 'isa' } } })
  })
})

describe('initI18n', () => {
  it('initialises with the requested language and the common namespace as default', async () => {
    const instance = await initI18n('en')
    expect(instance).toBe(i18n)
    expect(instance.isInitialized).toBe(true)
    expect(instance.t('actions.save')).toBe('Save')
    expect(instance.t('common:actions.save')).toBe('Save')
    expect(currentLanguage()).toBe('en')
  })

  it('has every required key in English', () => {
    for (const key of REQUIRED_EN_KEYS) {
      expect(i18n.exists(key, { lng: 'en' }), key).toBe(true)
      expect(i18n.t(key, { lng: 'en' }).length, key).toBeGreaterThan(0)
    }
  })

  it('has no key in Filipino that English lacks', () => {
    const enKeys = new Set(flattenKeys(en as Record<string, unknown>))
    for (const key of flattenKeys(fil as Record<string, unknown>)) expect(enKeys.has(key), key).toBe(true)
  })

  it('interpolates without escaping', async () => {
    await changeLanguage('en')
    expect(i18n.t('theme.themeToggleLabel', { next: 'Dark' })).toBe('Switch to Dark theme')
    expect(i18n.t('theme.themeToggleLabel', { next: '<Night red>' })).toBe('Switch to <Night red> theme')
  })

  it('returns strings, never null, for missing keys', async () => {
    await changeLanguage('en')
    expect(i18n.t('does.not.exist')).toBe('does.not.exist')
  })
})

describe('Filipino with English fallback', () => {
  it('translates the keys it has', async () => {
    expect(await changeLanguage('fil')).toBe('fil')
    expect(currentLanguage()).toBe('fil')
    expect(i18n.t('actions.save')).toBe('I-save')
    expect(i18n.t('nav.ship')).toBe('Barko')
    expect(i18n.t('status.overdue')).toBe('Lampas na')
  })

  it('falls back to English for missing keys', async () => {
    await changeLanguage('fil')
    expect(i18n.exists('disclaimer.crossCheck', { lng: 'fil', fallbackLng: [] })).toBe(false)
    expect(i18n.t('disclaimer.crossCheck')).toBe("Cross-check only. Doesn't replace official methods, publications or ECDIS.")
    expect(i18n.t('errors.generic')).toBe(i18n.t('errors.generic', { lng: 'en' }))
  })

  it('normalises regional codes and unknown languages', async () => {
    expect(await changeLanguage('fil-PH')).toBe('fil')
    expect(i18n.t('actions.cancel')).toBe('Kanselahin')
    expect(await changeLanguage('xx')).toBe('en')
    expect(i18n.t('actions.cancel')).toBe('Cancel')
  })

  it('re-initialisation only switches language', async () => {
    await initI18n('fil')
    expect(i18n.language).toBe('fil')
    await initI18n('en')
    expect(i18n.language).toBe('en')
  })
})

describe('page language', () => {
  it('<html lang> follows the UI language', async () => {
    await changeLanguage('fil')
    expect(document.documentElement.lang).toBe('fil')
    await changeLanguage('en')
    expect(document.documentElement.lang).toBe('en')
  })
})

describe('useT', () => {
  it('returns a translate function bound to the common namespace', async () => {
    await changeLanguage('en')
    const { result } = renderHook(() => useT())
    expect(result.current('actions.share')).toBe('Share')
    expect(result.current('nav.me')).toBe('Me')
  })
})

describe('i18n (adversarial)', () => {
  it('mirrors feature namespaces into common so t("feature.key") works, without overwriting common keys', () => {
    const mirrored = mirrorFeatureNamespaces({
      en: { common: { app: { name: 'A' }, nav: { home: 'Home' } }, settings: { title: 'Settings' }, nav: { home: 'CLOBBER' } },
      fil: { settings: { title: 'Mga Setting' } },
    })
    expect(mirrored.en?.common).toEqual({ app: { name: 'A' }, nav: { home: 'Home' }, settings: { title: 'Settings' } })
    expect(mirrored.en?.settings).toEqual({ title: 'Settings' })
    expect(mirrored.fil?.common).toEqual({ settings: { title: 'Mga Setting' } })
  })

  it('does not mutate its input', () => {
    const input = { en: { common: { a: '1' }, x: { b: '2' } } }
    mirrorFeatureNamespaces(input)
    expect(input).toEqual({ en: { common: { a: '1' }, x: { b: '2' } } })
  })

  it('concurrent initI18n calls settle on the last requested language', async () => {
    await Promise.all([initI18n('fil'), initI18n('en')])
    expect(i18n.isInitialized).toBe(true)
    expect(['en', 'fil']).toContain(i18n.language)
    await initI18n('en')
    expect(i18n.language).toBe('en')
  })

  it('normalises hostile language codes to English', () => {
    expect(normalizeLanguage('  FIL  ')).toBe('fil')
    expect(normalizeLanguage('__proto__')).toBe('en')
    expect(normalizeLanguage('-')).toBe('en')
    expect(normalizeLanguage('fil-PH-x-ship')).toBe('fil')
  })

  it('every English string is a non-empty string and no value is left untranslated as a key path', () => {
    for (const key of flattenKeys(en as Record<string, unknown>)) {
      const value = i18n.t(key, { lng: 'en' })
      expect(typeof value, key).toBe('string')
      expect(value.trim().length, key).toBeGreaterThan(0)
      expect(value, key).not.toBe(key)
    }
  })

  it('every Filipino interpolation keeps the same placeholders as English', () => {
    const placeholders = (s: string) => (s.match(/\{\{\s*\w+\s*\}\}/g) ?? []).sort()
    for (const key of flattenKeys(fil as Record<string, unknown>)) {
      const filValue = String(i18n.getResource('fil', 'common', key))
      const enValue = String(i18n.getResource('en', 'common', key))
      expect(placeholders(filValue), key).toEqual(placeholders(enValue))
    }
  })
})
