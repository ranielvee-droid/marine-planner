/**
 * Onboarding model: the draft shape, its defaults and repair, step order, per-step validation and
 * the small derived values (planned sign-off, watch blocks). Pure functions only; the screens and
 * `finish.ts` build on these, and the unit tests cover them directly.
 */
import { addMonthsYmd } from '@/lib/dates'
import { isValidImo, isValidMmsi, normalizeCallSign, normalizeImo } from '@/lib/text'
import { isValidYmd } from '@/domain/ymd'
import { presetBlocks, isWatchPreset } from '@/data/repositories/watchSchedules'
import { WATCH_PATTERNS, type Language, type WatchBlock, type WatchPattern } from '@/domain/types'

// ---------------------------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------------------------

export const STEPS = ['welcome', 'profile', 'ship', 'contract', 'watch', 'templates', 'security', 'backup'] as const
export type StepId = (typeof STEPS)[number]

export function isStepId(value: unknown): value is StepId {
  return typeof value === 'string' && (STEPS as readonly string[]).includes(value)
}

export function stepIndex(step: StepId): number {
  return STEPS.indexOf(step)
}

export function stepAt(index: number): StepId {
  return STEPS[Math.min(STEPS.length - 1, Math.max(0, Math.trunc(index)))] ?? 'welcome'
}

export function onboardingPath(step: StepId): string {
  return `/onboarding/${step}`
}

// ---------------------------------------------------------------------------------------------
// Draft
// ---------------------------------------------------------------------------------------------

/** drafts.ts key (row `draft.onboarding`, docs/architecture.md §7). */
export const DRAFT_KEY = 'onboarding'
export const DRAFT_VERSION = 1

export const RANK_SUGGESTIONS = ['thirdOfficer', 'secondOfficer', 'chiefOfficer', 'master', 'deckCadet'] as const
export type RankSuggestion = (typeof RANK_SUGGESTIONS)[number]

/** Stored in `ship.ship_type` as the English name (the demo seed does the same); shown translated. */
export const SHIP_TYPES = [
  { key: 'container', value: 'Container' },
  { key: 'bulk', value: 'Bulk carrier' },
  { key: 'tanker', value: 'Tanker' },
  { key: 'gas', value: 'LNG/LPG' },
  { key: 'general', value: 'General cargo' },
  { key: 'roro', value: 'Ro-Ro' },
  { key: 'passenger', value: 'Passenger' },
  { key: 'offshore', value: 'Offshore' },
  { key: 'other', value: 'Other' },
] as const
export type ShipTypeValue = (typeof SHIP_TYPES)[number]['value']

export const MONTH_SUGGESTIONS = [6, 8, 9] as const
export const MIN_CONTRACT_MONTHS = 1
export const MAX_CONTRACT_MONTHS = 12

export const REMINDER_DAY_CHOICES = [3, 7, 14] as const
export type ReminderDays = (typeof REMINDER_DAY_CHOICES)[number]

/** Custom watch blocks move in steps of 30 minutes. */
export const WATCH_STEP_MIN = 30
export const MINUTES_PER_DAY = 1440

export interface OnboardingDraft {
  v: typeof DRAFT_VERSION
  /** The step on screen when the draft was last saved (relaunch resumes here). */
  step: StepId
  /** Highest step index reached; steps up to here can be opened directly. */
  furthest: number
  profile: { fullName: string; rank: string; language: Language }
  ship: { name: string; imo: string; callSign: string; flag: string; shipType: ShipTypeValue | ''; mmsi: string }
  contract: {
    signOnDate: string
    /** As typed (string), parsed when validated. */
    months: string
    /** Hand-set planned sign-off; null = derived from sign-on + months. */
    plannedOverride: string | null
  }
  watch: { pattern: WatchPattern; blocks: WatchBlock[] }
  templates: { load: boolean }
  backup: { autoDaily: boolean; reminderDays: ReminderDays }
}

export function defaultDraft(language: Language = 'en'): OnboardingDraft {
  return {
    v: DRAFT_VERSION,
    step: 'welcome',
    furthest: 0,
    profile: { fullName: '', rank: '', language },
    ship: { name: '', imo: '', callSign: '', flag: '', shipType: '', mmsi: '' },
    contract: { signOnDate: '', months: '', plannedOverride: null },
    watch: { pattern: '4-8', blocks: presetBlocks('4-8') },
    templates: { load: true },
    backup: { autoDaily: true, reminderDays: 7 },
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value: unknown, max: number, fallback = ''): string => (typeof value === 'string' ? value.slice(0, max) : fallback)

function repairBlocks(value: unknown): WatchBlock[] | null {
  if (!Array.isArray(value)) return null
  const blocks: WatchBlock[] = []
  for (const item of value.slice(0, 2)) {
    if (!isRecord(item)) return null
    const { startMin, endMin } = item
    if (typeof startMin !== 'number' || typeof endMin !== 'number') return null
    if (!Number.isInteger(startMin) || !Number.isInteger(endMin) || startMin < 0 || endMin > MINUTES_PER_DAY) return null
    blocks.push({ startMin, endMin })
  }
  return blocks
}

/**
 * Turns whatever was stored under `draft.onboarding` into a usable draft: every field that is
 * valid is kept, the rest take defaults. A draft from a future version is still read field by field.
 */
export function repairDraft(raw: unknown, language: Language = 'en'): OnboardingDraft {
  const base = defaultDraft(language)
  if (!isRecord(raw)) return base
  const profile = isRecord(raw.profile) ? raw.profile : {}
  const ship = isRecord(raw.ship) ? raw.ship : {}
  const contract = isRecord(raw.contract) ? raw.contract : {}
  const watch = isRecord(raw.watch) ? raw.watch : {}
  const templates = isRecord(raw.templates) ? raw.templates : {}
  const backup = isRecord(raw.backup) ? raw.backup : {}

  const pattern: WatchPattern = typeof watch.pattern === 'string' && (WATCH_PATTERNS as readonly string[]).includes(watch.pattern) ? (watch.pattern as WatchPattern) : base.watch.pattern
  // Presets and "none" always take their own blocks (a stored list that disagrees with the pattern
  // would draw the wrong strip and be ignored on finish); custom keeps a stored pair of blocks.
  const blocks = blocksFor(pattern, pattern === 'custom' ? repairBlocks(watch.blocks) : null)
  const shipType = SHIP_TYPES.find((type) => type.value === ship.shipType)?.value ?? ''
  const reminder = REMINDER_DAY_CHOICES.find((days) => days === backup.reminderDays) ?? base.backup.reminderDays
  const furthest = typeof raw.furthest === 'number' && Number.isFinite(raw.furthest) ? Math.min(STEPS.length - 1, Math.max(0, Math.trunc(raw.furthest))) : 0
  const step = isStepId(raw.step) && stepIndex(raw.step) <= furthest ? raw.step : stepAt(furthest)

  return {
    v: DRAFT_VERSION,
    step,
    furthest,
    profile: {
      fullName: text(profile.fullName, 200),
      rank: text(profile.rank, 100),
      language: profile.language === 'fil' || profile.language === 'en' ? profile.language : base.profile.language,
    },
    ship: {
      name: text(ship.name, 200),
      imo: text(ship.imo, 20),
      callSign: text(ship.callSign, 20),
      flag: text(ship.flag, 100),
      shipType,
      mmsi: text(ship.mmsi, 20),
    },
    contract: {
      signOnDate: text(contract.signOnDate, 10),
      months: text(contract.months, 3),
      plannedOverride: typeof contract.plannedOverride === 'string' ? contract.plannedOverride.slice(0, 10) : null,
    },
    watch: { pattern, blocks },
    templates: { load: typeof templates.load === 'boolean' ? templates.load : base.templates.load },
    backup: { autoDaily: typeof backup.autoDaily === 'boolean' ? backup.autoDaily : base.backup.autoDaily, reminderDays: reminder },
  }
}

// ---------------------------------------------------------------------------------------------
// Watch schedule
// ---------------------------------------------------------------------------------------------

/** Default blocks for custom: the 4–8 pattern, a sensible place to start editing. */
export const DEFAULT_CUSTOM_BLOCKS: readonly WatchBlock[] = presetBlocks('4-8')

/**
 * The blocks shown for a pattern. Presets give their fixed blocks, `none` has none, `custom`
 * keeps the previous blocks when there were two, else starts from the 4–8 hours.
 */
export function blocksFor(pattern: WatchPattern, previous: readonly WatchBlock[] | null): WatchBlock[] {
  if (pattern === 'none') return []
  if (isWatchPreset(pattern)) return presetBlocks(pattern)
  if (previous && previous.length === 2) return previous.map((b) => ({ ...b }))
  return DEFAULT_CUSTOM_BLOCKS.map((b) => ({ ...b }))
}

/** `90` → `01:30`; `1440` → `24:00` (end of day). */
export function formatMinuteOfDay(minutes: number): string {
  const m = Math.min(MINUTES_PER_DAY, Math.max(0, Math.round(minutes)))
  const h = Math.floor(m / 60)
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** Moves one edge of a custom block by `delta` minutes, kept on the 30-minute grid and inside the day. */
export function nudgeBlock(block: WatchBlock, edge: 'start' | 'end', delta: number): WatchBlock {
  const snap = (value: number): number => Math.round(value / WATCH_STEP_MIN) * WATCH_STEP_MIN
  if (edge === 'start') {
    const startMin = Math.min(block.endMin - WATCH_STEP_MIN, Math.max(0, snap(block.startMin + delta)))
    return { ...block, startMin }
  }
  const endMin = Math.max(block.startMin + WATCH_STEP_MIN, Math.min(MINUTES_PER_DAY, snap(block.endMin + delta)))
  return { ...block, endMin }
}

export type WatchError = 'blockOrder' | 'blockGrid' | 'blockOverlap'

export function validateWatch(watch: OnboardingDraft['watch']): WatchError | null {
  if (watch.pattern !== 'custom') return null
  for (const b of watch.blocks) {
    if (b.endMin <= b.startMin) return 'blockOrder'
    if (b.startMin % WATCH_STEP_MIN !== 0 || b.endMin % WATCH_STEP_MIN !== 0 || b.startMin < 0 || b.endMin > MINUTES_PER_DAY) return 'blockGrid'
  }
  const sorted = [...watch.blocks].sort((a, b) => a.startMin - b.startMin)
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i]!.startMin < sorted[i - 1]!.endMin) return 'blockOverlap'
  }
  return null
}

// ---------------------------------------------------------------------------------------------
// Validation (error values are i18n keys under `onboarding:errors.*`)
// ---------------------------------------------------------------------------------------------

export type ProfileErrors = Partial<Record<'fullName' | 'rank', string>>
export type ShipErrors = Partial<Record<'name' | 'imo' | 'callSign' | 'flag' | 'mmsi', string>>
export type ContractErrors = Partial<Record<'signOnDate' | 'months' | 'plannedOverride', string>>

export function validateProfile(profile: OnboardingDraft['profile']): ProfileErrors {
  const errors: ProfileErrors = {}
  if (profile.fullName.trim().length > 200) errors.fullName = 'tooLong'
  if (profile.rank.trim().length > 100) errors.rank = 'tooLong'
  return errors
}

export type ImoProblem = 'imoFormat' | 'imoCheck' | null

/** Blank is fine (optional). Otherwise seven digits whose check digit matches. */
export function imoProblem(input: string): ImoProblem {
  if (input.trim() === '') return null
  const digits = normalizeImo(input)
  if (!digits) return 'imoFormat'
  return isValidImo(digits) ? null : 'imoCheck'
}

/** MMSI as typed, spaces removed. */
export function normalizeMmsiInput(input: string): string {
  return input.replace(/\s+/g, '')
}

export function mmsiProblem(input: string): 'mmsiFormat' | null {
  const value = normalizeMmsiInput(input)
  if (value === '') return null
  return isValidMmsi(value) ? null : 'mmsiFormat'
}

export function callSignProblem(input: string): 'callSignFormat' | null {
  const value = normalizeCallSign(input)
  if (value === '') return null
  return /^[A-Z0-9]{2,8}$/.test(value) ? null : 'callSignFormat'
}

export function validateShip(ship: OnboardingDraft['ship']): ShipErrors {
  const errors: ShipErrors = {}
  if (ship.name.trim() === '') errors.name = 'shipNameRequired'
  const imo = imoProblem(ship.imo)
  if (imo) errors.imo = imo
  const callSign = callSignProblem(ship.callSign)
  if (callSign) errors.callSign = callSign
  const mmsi = mmsiProblem(ship.mmsi)
  if (mmsi) errors.mmsi = mmsi
  if (ship.flag.trim().length > 100) errors.flag = 'tooLong'
  return errors
}

/** `''` → null (blank); a whole number 1–12 → that number; anything else → NaN (invalid). */
export function parseMonths(input: string): number | null {
  const value = input.trim()
  if (value === '') return null
  if (!/^\d{1,3}$/.test(value)) return Number.NaN
  const months = Number(value)
  return months >= MIN_CONTRACT_MONTHS && months <= MAX_CONTRACT_MONTHS ? months : Number.NaN
}

/**
 * Formats digits typed into a date field as `YYYY-MM-DD` while typing (so a numeric keypad is
 * enough): `20261` → `2026-1`, `20261215` → `2026-12-15`. Non-digits are dropped, 8 digits max.
 */
export function maskYmdInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 4) return digits
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`
}

/** Derived planned sign-off (sign-on + months), or null while either is missing or invalid. */
export function derivedSignOff(contract: OnboardingDraft['contract']): string | null {
  const months = parseMonths(contract.months)
  if (months === null || Number.isNaN(months) || !isValidYmd(contract.signOnDate)) return null
  return addMonthsYmd(contract.signOnDate, months)
}

/** The planned sign-off that will be stored: the hand-set date when valid, else the derived one. */
export function plannedSignOff(contract: OnboardingDraft['contract']): string | null {
  const override = contract.plannedOverride
  if (override === null || override.trim() === '') return derivedSignOff(contract)
  return isValidYmd(override) ? override : null
}

export function validateContract(contract: OnboardingDraft['contract']): ContractErrors {
  const errors: ContractErrors = {}
  const signOn = contract.signOnDate.trim()
  if (signOn !== '' && !isValidYmd(signOn)) errors.signOnDate = 'dateFormat'
  const months = parseMonths(contract.months)
  if (months !== null && Number.isNaN(months)) errors.months = 'monthsRange'
  const override = contract.plannedOverride?.trim() ?? ''
  if (contract.plannedOverride !== null && override !== '') {
    if (!isValidYmd(override)) errors.plannedOverride = 'dateFormat'
    else if (isValidYmd(signOn) && override <= signOn) errors.plannedOverride = 'signOffBeforeSignOn'
  }
  return errors
}

export type StepErrors = ProfileErrors | ShipErrors | ContractErrors | { watch?: WatchError }

/** Errors that stop the user leaving `step` with Next; `{}` when the step is fine. */
export function validateStep(step: StepId, draft: OnboardingDraft): Record<string, string> {
  switch (step) {
    case 'profile':
      return validateProfile(draft.profile)
    case 'ship':
      return validateShip(draft.ship)
    case 'contract':
      return validateContract(draft.contract)
    case 'watch': {
      const error = validateWatch(draft.watch)
      return error ? { watch: error } : {}
    }
    default:
      return {}
  }
}

export function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some(Boolean)
}

/** The first step (in order) whose data is not valid, or null when the whole draft can be finished. */
export function firstInvalidStep(draft: OnboardingDraft): StepId | null {
  for (const step of STEPS) if (hasErrors(validateStep(step, draft))) return step
  return null
}
