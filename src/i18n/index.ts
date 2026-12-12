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

// One JSON per feature per language; everything is bundled, nothing is fetched.
const localeModules = import.meta.glob<{ default: ResourceTree }>('./locales/*/*.json', { eager: true })

export const resources: Resource = buildResources(localeModules)

export const namespaces: readonly string[] = Object.keys(resources[DEFAULT_LANGUAGE] ?? {})

/** The shared i18next instance (also what react-i18next binds to). */
export const i18n: I18n = i18next

/**
 * Initialises i18next with the saved language. Idempotent: a second call only
 * switches the language. Missing Filipino keys fall back to English.
 */
export async function initI18n(language?: string | null): Promise<I18n> {
  const lng = normalizeLanguage(language)
  if (i18n.isInitialized) {
    if (i18n.language !== lng) await i18n.changeLanguage(lng)
    return i18n
  }
  await i18n.use(initReactI18next).init({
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
