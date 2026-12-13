/**
 * Preset document types for the certificate register (brief §6.1 b). Keys are stable: they are
 * stored in `certificate.type_key` and must never be renamed or reused. Labels are short generic
 * names in `src/i18n/locales/<lng>/certificates.json` under `types.<key>`; nothing here is copied
 * from IMO, STCW or MARINA publications.
 *
 * Flags:
 * - `sixMonthRule`: passports and visas. Shown as "expiring soon" from 6 months before expiry
 *   whatever the alert windows, and "documents for next contract" wants 6 months left at sign-off.
 * - `isCourse`: a training course (the form offers training centre and course dates).
 */
import type { Certificate, CertificateCategory } from './types'

export interface CertificatePreset {
  key: string
  category: CertificateCategory
  /** i18n key usable with the default namespace: `t(preset.labelKey)`. */
  labelKey: string
  sixMonthRule: boolean
  isCourse: boolean
}

type PresetSpec = readonly [key: string, category: CertificateCategory, flags?: { sixMonthRule?: boolean; isCourse?: boolean }]

const SPECS: readonly PresetSpec[] = [
  // Identity and travel
  ['passport', 'identity', { sixMonthRule: true }],
  ['sirb', 'identity'],
  ['sid', 'identity'],
  ['visa_us_c1d', 'identity', { sixMonthRule: true }],
  ['visa_schengen', 'identity', { sixMonthRule: true }],
  ['visa_other', 'identity', { sixMonthRule: true }],
  ['national_id', 'identity'],
  ['flag_seaman_book', 'identity'],
  // Competency
  ['coc', 'competency'],
  ['coe', 'competency'],
  ['gmdss_goc', 'competency'],
  ['ecdis_generic', 'competency', { isCourse: true }],
  ['ecdis_type_specific', 'competency', { isCourse: true }],
  // STCW courses
  ['bt', 'stcw', { isCourse: true }],
  ['pscrb', 'stcw', { isCourse: true }],
  ['aff', 'stcw', { isCourse: true }],
  ['mefa', 'stcw', { isCourse: true }],
  ['meca', 'stcw', { isCourse: true }],
  ['sso', 'stcw', { isCourse: true }],
  ['sdsd', 'stcw', { isCourse: true }],
  ['radar_arpa', 'stcw', { isCourse: true }],
  ['brm', 'stcw', { isCourse: true }],
  ['btm', 'stcw', { isCourse: true }],
  ['erm', 'stcw', { isCourse: true }],
  ['stcw_other', 'stcw', { isCourse: true }],
  // Medical
  ['medical', 'medical'],
  ['yellow_fever', 'medical'],
  ['vaccination_other', 'medical'],
  ['drug_alcohol_test', 'medical'],
  // Company
  ['company_training', 'company', { isCourse: true }],
  ['familiarisation', 'company', { isCourse: true }],
  ['contract', 'company'],
]

export const CERTIFICATE_PRESETS: readonly CertificatePreset[] = SPECS.map(([key, category, flags]) => ({
  key,
  category,
  labelKey: `certificates:types.${key}`,
  sixMonthRule: flags?.sixMonthRule ?? false,
  isCourse: flags?.isCourse ?? false,
}))

const BY_KEY: ReadonlyMap<string, CertificatePreset> = new Map(CERTIFICATE_PRESETS.map((p) => [p.key, p]))

export function getCertificatePreset(key: string | null | undefined): CertificatePreset | null {
  return typeof key === 'string' ? (BY_KEY.get(key) ?? null) : null
}

export function isCertificatePresetKey(key: unknown): key is string {
  return typeof key === 'string' && BY_KEY.has(key)
}

/** Presets of one category, in list order (the type picker groups by category). */
export function presetsByCategory(category: CertificateCategory): CertificatePreset[] {
  return CERTIFICATE_PRESETS.filter((p) => p.category === category)
}

/** i18n key of a category label: `t(categoryLabelKey('stcw'))`. */
export function categoryLabelKey(category: CertificateCategory): string {
  return `certificates:categories.${category}`
}

/**
 * Whether the 6-month validity rule applies: presets flagged `sixMonthRule` (passport, visas), or
 * a custom identity document whose label mentions a passport or visa.
 */
export function followsSixMonthRule(cert: Pick<Certificate, 'typeKey' | 'customType' | 'category'>): boolean {
  const preset = getCertificatePreset(cert.typeKey)
  if (preset) return preset.sixMonthRule
  return cert.category === 'identity' && typeof cert.customType === 'string' && /passport|visa/i.test(cert.customType)
}

/** Whether the form should offer course fields (training centre, course dates). */
export function isCourseType(cert: Pick<Certificate, 'typeKey' | 'category'>): boolean {
  const preset = getCertificatePreset(cert.typeKey)
  return preset ? preset.isCourse : cert.category === 'stcw' || cert.category === 'company'
}

/**
 * Display label for any certificate: a non-empty custom label wins (so "Other STCW course" can be
 * named), else the translated preset label, else "Document".
 * `t` is i18next's `t` (or any key → text function).
 */
export function certificateTypeLabel(cert: Pick<Certificate, 'typeKey' | 'customType'>, t: (key: string) => string): string {
  const custom = cert.customType?.trim()
  if (custom) return custom
  const preset = getCertificatePreset(cert.typeKey)
  if (preset) return t(preset.labelKey)
  return t('certificates:types.unknown')
}
