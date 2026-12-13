import i18next, { type i18n as I18n, type Resource, type TFunction } from 'i18next'
import { initReactI18next, useTranslation } from 'react-i18next'

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'fil', label: 'Filipino' },
] as const

export type LanguageCode = (typeof SUPPORTED_LANGUAGES)[number]['code']

export const DEFAULT_LANGUAGE: LanguageCode = 'en'
export const DEFAULT_NAMESPACE = 'common'

const LANGUAGE_CODES: readonly string[] = SUPPORTED_LANGUAGES.map((language) => language.code)

export function isSupportedLanguage(code: unknown): code is LanguageCode {
  return typeof code === 'string' && LANGUAGE_CODES.includes(code)
}

/** `fil-PH` → `fil`, `EN` → `en`, unknown or empty → `en`. */
export function normalizeLanguage(code: string | null | undefined): LanguageCode {
  if (!code) return DEFAULT_LANGUAGE
  const lower = code.trim().toLowerCase()
  if (isSupportedLanguage(lower)) return lower
  const base = lower.split(/[-_]/)[0] ?? ''
  return isSupportedLanguage(base) ? base : DEFAULT_LANGUAGE
}

type ResourceTree = Record<string, unknown>
type LocaleModules = Record<string, { default: ResourceTree }>

const LOCALE_PATH = /\/locales\/([^/]+)\/([^/]+)\.json$/

/**
 * Turns the glob result into i18next resources: folder = language, file = namespace.
 * `./locales/en/common.json` → resources.en.common. Exported for tests.
 */
export function buildResources(modules: LocaleModules): Resource {
  const resources: Resource = {}
  for (const [path, module] of Object.entries(modules)) {
    const match = LOCALE_PATH.exec(path)
    if (!match) continue
    const [, language, namespace] = match
    if (!language || !namespace) continue
    const bundle = (resources[language] ??= {})
    bundle[namespace] = module.default
  }
  return resources
}

/**
 * architecture.md §11 writes keys as `t('feature.key')` against the default namespace,
 * while each feature file is also its own namespace (`useT('feature')`). Both work:
 * every non-default namespace is mirrored into the default one under its file name,
 * unless the default namespace already owns that top-level key (it is never overwritten).
 * Returns a new object; the input is not mutated. Exported for tests.
 */
export function mirrorFeatureNamespaces(input: Resource, defaultNs: string = DEFAULT_NAMESPACE): Resource {
  const output: Resource = {}
  for (const [language, bundle] of Object.entries(input)) {
    const base: ResourceTree = { ...((bundle[defaultNs] as ResourceTree | undefined) ?? {}) }
    for (const [namespace, tree] of Object.entries(bundle)) {
      if (namespace === defaultNs || Object.hasOwn(base, namespace)) continue
      base[namespace] = tree
    }
    output[language] = { ...bundle, [defaultNs]: base }
  }
  return output
}

// One JSON per feature per language; everything is bundled, nothing is fetched.
const localeModules = import.meta.glob<{ default: ResourceTree }>('./locales/*/*.json', { eager: true })

export const resources: Resource = mirrorFeatureNamespaces(buildResources(localeModules))

export const namespaces: readonly string[] = Object.keys(resources[DEFAULT_LANGUAGE] ?? {})

/** The shared i18next instance (also what react-i18next binds to). */
export const i18n: I18n = i18next

/**
 * Initialises i18next with the saved language. Idempotent: a second call only
 * switches the language. Missing Filipino keys fall back to English.
 */
let initialising: Promise<unknown> | null = null

/** `<html lang>` follows the UI language (screen readers pick their voice from it; hyphenation and quotes too). */
function syncDocumentLanguage(lng: string | undefined): void {
  if (typeof document === 'undefined' || !lng) return
  document.documentElement.lang = normalizeLanguage(lng)
}

i18n.on('languageChanged', syncDocumentLanguage)

export async function initI18n(language?: string | null): Promise<I18n> {
  const lng = normalizeLanguage(language)
  // A second caller racing the first (boot + a provider) waits for the same init
  // instead of registering the React binding and initialising twice.
  if (initialising) await initialising
  if (i18n.isInitialized) {
    if (i18n.language !== lng) await i18n.changeLanguage(lng)
    return i18n
  }
  initialising = i18n.use(initReactI18next).init({
    lng,
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: [...LANGUAGE_CODES],
    resources,
    ns: [...namespaces],
    defaultNS: DEFAULT_NAMESPACE,
    interpolation: { escapeValue: false },
    returnNull: false,
    returnEmptyString: false,
  })
  try {
    await initialising
  } finally {
    initialising = null
  }
  syncDocumentLanguage(i18n.resolvedLanguage ?? i18n.language)
  return i18n
}

/** Switches language (unknown codes fall back to English) and returns the code applied. */
export async function changeLanguage(code: string): Promise<LanguageCode> {
  const lng = normalizeLanguage(code)
  await i18n.changeLanguage(lng)
  return lng
}

export function currentLanguage(): LanguageCode {
  return normalizeLanguage(i18n.resolvedLanguage ?? i18n.language)
}

/** `const t = useT()` or `useT('settings')`: the translate function for one namespace. */
export function useT(namespace: string = DEFAULT_NAMESPACE): TFunction {
  const { t } = useTranslation(namespace)
  return t
}
