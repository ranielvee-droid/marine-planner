/**
 * Presets for the ship's LSA/FFA register and ship certificates (Phase 3 brief §6.2, §6.3).
 *
 * Keys are stable: they are stored (`lsa_item.type_key`, `lsa_due.kind`, `ship_certificate.type_key`)
 * and must never be renamed or reused. Labels are short generic names in
 * `src/i18n/locales/<lng>/shipregister.json`; nothing here is copied from SOLAS, the LSA or FSS
 * Codes, manufacturers' manuals or company SMS text.
 *
 * Every default interval carries `verify: true`: the UI shows "Verify against your ship's PMS, flag
 * and manufacturer" (`VERIFY_NOTE_KEY`) wherever a default is shown. Nothing here is authoritative.
 */
import type { LsaCategory, LsaDueKind, LsaDueMode, ShipCertificate, SurveyMode } from './types'

/** The visible note on every default interval, default checklist and survey window. */
export const VERIFY_NOTE_KEY = 'shipregister:verifyNote'

// ---------------------------------------------------------------------------------------------
// Due kinds

export interface LsaDueKindInfo {
  key: LsaDueKind
  labelKey: string
  /** Past the date reads "Expired" (pyrotechnics, HRUs, batteries), otherwise "Overdue". */
  expires: boolean
  /** The mode a new due of this kind starts in. */
  defaultMode: LsaDueMode
}

const DUE_KIND_SPECS: ReadonlyArray<readonly [LsaDueKind, boolean, LsaDueMode]> = [
  ['service', false, 'interval'],
  ['annual_inspection', false, 'interval'],
  ['annual_test', false, 'interval'],
  ['shore_maintenance', false, 'interval'],
  ['hru_expiry', true, 'interval'],
  ['battery_expiry', true, 'expiry'],
  ['expiry', true, 'expiry'],
  ['hydrostatic_test', false, 'expiry'],
  ['end_for_end', false, 'interval'],
  ['renewal', false, 'interval'],
  ['release_gear_test', false, 'interval'],
  ['custom', false, 'interval'],
]

export const LSA_DUE_KIND_INFO: readonly LsaDueKindInfo[] = DUE_KIND_SPECS.map(([key, expires, defaultMode]) => ({
  key,
  labelKey: `shipregister:dueKinds.${key}`,
  expires,
  defaultMode,
}))

const DUE_KIND_BY_KEY: ReadonlyMap<string, LsaDueKindInfo> = new Map(LSA_DUE_KIND_INFO.map((k) => [k.key, k]))

export function getDueKindInfo(kind: string | null | undefined): LsaDueKindInfo | null {
  return typeof kind === 'string' ? (DUE_KIND_BY_KEY.get(kind) ?? null) : null
}

/** True for kinds whose lapse reads "Expired" (expiry, HRU expiry, battery expiry). */
export function dueKindExpires(kind: string): boolean {
  return getDueKindInfo(kind)?.expires ?? false
}

/** Display label of a due: its custom label when set, else the kind's translated label. */
export function dueLabel(due: { kind: string; customLabel?: string | null }, t: (key: string) => string): string {
  const custom = due.customLabel?.trim()
  if (custom) return custom
  return t(getDueKindInfo(due.kind)?.labelKey ?? 'shipregister:dueKinds.custom')
}

// ---------------------------------------------------------------------------------------------
// LSA/FFA item presets

/** A default tracked date of a preset. */
export interface PresetDue {
  kind: LsaDueKind
  mode: LsaDueMode
  /** Interval mode only. */
  intervalMonths: number | null
  /** Always true: show the verify note beside it. */
  verify: true
}

/** Grouping inside a category (the register and the type picker group by it). */
export const LSA_GROUPS = ['survival_craft', 'radio', 'pyrotechnics', 'personal', 'lifebuoys', 'portable', 'fixed', 'firefighter'] as const
export type LsaGroup = (typeof LSA_GROUPS)[number]

export interface LsaPreset {
  key: string
  category: LsaCategory
  group: LsaGroup
  /** i18n key usable with the default namespace: `t(preset.labelKey)`. */
  labelKey: string
  /** Counted by location (one item per location with a quantity). */
  countByLocation: boolean
  /** Default tracked dates, in display order. */
  dues: readonly PresetDue[]
}

const every = (kind: LsaDueKind, months: number): PresetDue => ({ kind, mode: 'interval', intervalMonths: months, verify: true })
const fixed = (kind: LsaDueKind): PresetDue => ({ kind, mode: 'expiry', intervalMonths: null, verify: true })

type LsaPresetSpec = readonly [key: string, category: LsaCategory, group: LsaGroup, dues: readonly PresetDue[], countByLocation?: boolean]

const LSA_SPECS: readonly LsaPresetSpec[] = [
  // LSA: survival craft and launching
  ['liferaft', 'lsa', 'survival_craft', [every('service', 12), every('hru_expiry', 24)]],
  ['lifeboat', 'lsa', 'survival_craft', [every('service', 12)]],
  ['rescue_boat', 'lsa', 'survival_craft', [every('service', 12)]],
  ['davit_falls', 'lsa', 'survival_craft', [every('end_for_end', 30), every('renewal', 60), every('release_gear_test', 60)]],
  // LSA: radio life-saving appliances
  ['epirb', 'lsa', 'radio', [fixed('battery_expiry'), every('hru_expiry', 24), every('annual_test', 12), every('shore_maintenance', 60)]],
  ['sart', 'lsa', 'radio', [fixed('battery_expiry')]],
  // LSA: pyrotechnics
  ['rocket_parachute_flare', 'lsa', 'pyrotechnics', [fixed('expiry')]],
  ['hand_flare', 'lsa', 'pyrotechnics', [fixed('expiry')]],
  ['buoyant_smoke_signal', 'lsa', 'pyrotechnics', [fixed('expiry')]],
  ['line_throwing_appliance', 'lsa', 'pyrotechnics', [fixed('expiry')]],
  // LSA: personal, counted by location
  ['lifejacket', 'lsa', 'personal', [], true],
  ['immersion_suit', 'lsa', 'personal', [], true],
  ['tpa', 'lsa', 'personal', [], true],
  // LSA: lifebuoys, counted by location
  ['lifebuoy', 'lsa', 'lifebuoys', [], true],
  ['lifebuoy_light', 'lsa', 'lifebuoys', [fixed('battery_expiry')], true],
  ['lifebuoy_smoke_signal', 'lsa', 'lifebuoys', [fixed('expiry')], true],
  // FFA: portable
  ['portable_extinguisher', 'ffa', 'portable', [every('annual_inspection', 12), fixed('hydrostatic_test')]],
  ['scba_cylinder', 'ffa', 'portable', [fixed('hydrostatic_test')]],
  ['eebd', 'ffa', 'portable', [fixed('hydrostatic_test')]],
  // FFA: fixed systems
  ['fixed_co2', 'ffa', 'fixed', [every('service', 12)]],
  ['fixed_other', 'ffa', 'fixed', [every('service', 12)]],
  // FFA: fire-fighter's equipment and hoses
  ['firemans_outfit', 'ffa', 'firefighter', []],
  ['fire_hose', 'ffa', 'firefighter', [], true],
  ['nozzle', 'ffa', 'firefighter', [], true],
  ['intl_shore_connection', 'ffa', 'firefighter', []],
]

export const LSA_PRESETS: readonly LsaPreset[] = LSA_SPECS.map(([key, category, group, dues, countByLocation]) => ({
  key,
  category,
  group,
  labelKey: `shipregister:lsaTypes.${key}`,
  countByLocation: countByLocation ?? false,
  dues,
}))

const LSA_BY_KEY: ReadonlyMap<string, LsaPreset> = new Map(LSA_PRESETS.map((p) => [p.key, p]))

export function getLsaPreset(key: string | null | undefined): LsaPreset | null {
  return typeof key === 'string' ? (LSA_BY_KEY.get(key) ?? null) : null
}

export function isLsaPresetKey(key: unknown): key is string {
  return typeof key === 'string' && LSA_BY_KEY.has(key)
}

/** Presets of one category, in list order (the type picker). */
export function lsaPresetsByCategory(category: LsaCategory): LsaPreset[] {
  return LSA_PRESETS.filter((p) => p.category === category)
}

export function lsaCategoryLabelKey(category: LsaCategory): string {
  return `shipregister:categories.${category}`
}

export function lsaGroupLabelKey(group: LsaGroup): string {
  return `shipregister:groups.${group}`
}

/** Display label of an item type: a non-empty custom label wins, else the preset, else "Equipment". */
export function lsaTypeLabel(item: { typeKey: string | null; customType: string | null }, t: (key: string) => string): string {
  const custom = item.customType?.trim()
  if (custom) return custom
  const preset = getLsaPreset(item.typeKey)
  return t(preset ? preset.labelKey : 'shipregister:lsaTypes.unknown')
}

// ---------------------------------------------------------------------------------------------
// Ship certificate presets

export interface ShipCertificatePreset {
  key: string
  labelKey: string
  /** Default survey arrangement when the preset is chosen (editable). */
  surveyMode: SurveyMode
  /** Default intermediate window with 'annual_intermediate'. */
  intermediateYear: 2 | 3 | null
  /** Usually issued without an expiry date. */
  noExpiry: boolean
  /** Always true: survey arrangements and windows carry the verify note. */
  verify: true
}

type CertSpec = readonly [key: string, surveyMode: SurveyMode, flags?: { noExpiry?: boolean }]

/** The owner's list first (§6.3), then a few common ones. */
const CERT_SPECS: readonly CertSpec[] = [
  ['safety_construction', 'annual_intermediate'],
  ['safety_equipment', 'annual'],
  ['safety_radio', 'annual'],
  ['load_line', 'annual'],
  ['iopp', 'annual_intermediate'],
  ['ispp', 'none'],
  ['iapp', 'annual_intermediate'],
  ['ism_smc', 'none'],
  ['ism_doc_copy', 'none'],
  ['issc', 'none'],
  ['mlc', 'none'],
  ['tonnage', 'none', { noExpiry: true }],
  ['registry', 'none'],
  ['safe_manning', 'none', { noExpiry: true }],
  // Common others
  ['iee', 'none', { noExpiry: true }],
  ['bwm', 'annual_intermediate'],
  ['afs', 'none', { noExpiry: true }],
  ['class_hull_machinery', 'annual_intermediate'],
  ['sanitation', 'none'],
  ['clc_insurance', 'none'],
  ['bunker_insurance', 'none'],
  ['wreck_removal_insurance', 'none'],
  ['document_of_compliance_dg', 'none'],
]

export const SHIP_CERTIFICATE_PRESETS: readonly ShipCertificatePreset[] = CERT_SPECS.map(([key, surveyMode, flags]) => ({
  key,
  labelKey: `shipregister:certTypes.${key}`,
  surveyMode,
  intermediateYear: surveyMode === 'annual_intermediate' ? 2 : null,
  noExpiry: flags?.noExpiry ?? false,
  verify: true,
}))

const CERT_BY_KEY: ReadonlyMap<string, ShipCertificatePreset> = new Map(SHIP_CERTIFICATE_PRESETS.map((p) => [p.key, p]))

export function getShipCertificatePreset(key: string | null | undefined): ShipCertificatePreset | null {
  return typeof key === 'string' ? (CERT_BY_KEY.get(key) ?? null) : null
}

export function isShipCertificatePresetKey(key: unknown): key is string {
  return typeof key === 'string' && CERT_BY_KEY.has(key)
}

/** Display label: a non-empty custom name wins, else the preset label, else "Certificate". */
export function shipCertificateLabel(cert: Pick<ShipCertificate, 'typeKey' | 'customName'>, t: (key: string) => string): string {
  const custom = cert.customName?.trim()
  if (custom) return custom
  const preset = getShipCertificatePreset(cert.typeKey)
  return t(preset ? preset.labelKey : 'shipregister:certTypes.unknown')
}
