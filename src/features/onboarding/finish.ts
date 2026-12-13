/**
 * Finishing onboarding: one database transaction creates the person, the ship, the current
 * contract and its watch schedule, writes the settings and clears the draft. Either all of it is
 * stored or none of it (a failure rolls back and leaves the draft in place for a retry).
 */
import type { Database } from '@/data/db/Database'
import { clearDraft } from '@/data/autosave/drafts'
import {
  createAssignment,
  createPerson,
  createShip,
  getFirstPerson,
  getSetting,
  setSetting,
  upsertWatchSchedule,
  type Executor,
} from '@/data/repositories'
import { nowIso } from '@/domain/ids'
import { onboardingSettingSchema, type Settings } from '@/domain/settings'
import type { Person, Ship, ShipAssignment, WatchSchedule } from '@/domain/types'
import { normalizeCallSign, normalizeImo } from '@/lib/text'

import {
  DRAFT_KEY,
  firstInvalidStep,
  normalizeMmsiInput,
  parseMonths,
  plannedSignOff,
  type OnboardingDraft,
  type StepId,
} from './model'

export class OnboardingIncompleteError extends Error {
  readonly step: StepId
  constructor(step: StepId) {
    super(`Onboarding step "${step}" is not complete`)
    this.name = 'OnboardingIncompleteError'
    this.step = step
  }
}

/** A person already exists on this device: finishing again would create a second profile. */
export class AlreadyOnboardedError extends Error {
  constructor() {
    super('This device already has a profile')
    this.name = 'AlreadyOnboardedError'
  }
}

export interface FinishResult {
  person: Person
  ship: Ship
  assignment: ShipAssignment
  watchSchedule: WatchSchedule
  settings: Pick<Settings, 'language' | 'backup' | 'onboarding'>
}

const blankToNull = (value: string): string | null => (value.trim() === '' ? null : value.trim())

/**
 * The onboarding setting with the templates choice. `onboarding.loadTemplates` is not (yet) a
 * field of the domain schema (see docs/integration-notes/onboarding.md, request 1); until it is,
 * zod would strip it, so the choice is kept inside the schema's free-form `draft` record.
 * `readLoadTemplates()` reads it from either place.
 */
export function onboardingSettingValue(completedAt: string, loadTemplates: boolean): Settings['onboarding'] {
  if ('loadTemplates' in onboardingSettingSchema.shape) {
    return { completedAt, loadTemplates } as Settings['onboarding']
  }
  return { completedAt, draft: { loadTemplates } }
}

/** True when the user asked for the default Third Officer templates (default true). */
export function readLoadTemplates(onboarding: Settings['onboarding']): boolean {
  const direct = (onboarding as { loadTemplates?: unknown }).loadTemplates
  if (typeof direct === 'boolean') return direct
  const nested = onboarding.draft?.loadTemplates
  return typeof nested === 'boolean' ? nested : true
}

async function writeAll(tx: Executor, draft: OnboardingDraft, completedAt: string): Promise<FinishResult> {
  // Checked inside the transaction, so a double submit or a second window can never add a second person.
  if (await getFirstPerson(tx)) throw new AlreadyOnboardedError()
  const rank = draft.profile.rank.trim()
  const person = await createPerson(tx, { fullName: draft.profile.fullName.trim(), rank })
  const ship = await createShip(tx, {
    name: draft.ship.name.trim(),
    imo: draft.ship.imo.trim() === '' ? null : normalizeImo(draft.ship.imo),
    callSign: blankToNull(normalizeCallSign(draft.ship.callSign)),
    flag: blankToNull(draft.ship.flag),
    shipType: blankToNull(draft.ship.shipType),
    mmsi: blankToNull(normalizeMmsiInput(draft.ship.mmsi)),
  })
  const months = parseMonths(draft.contract.months)
  const signOn = blankToNull(draft.contract.signOnDate)
  const assignment = await createAssignment(tx, {
    personId: person.id,
    shipId: ship.id,
    rank,
    signOnDate: signOn,
    contractMonths: months === null || Number.isNaN(months) ? null : months,
    plannedSignOffDate: plannedSignOff(draft.contract),
    isCurrent: true,
  })
  const watchSchedule = await upsertWatchSchedule(tx, {
    assignmentId: assignment.id,
    pattern: draft.watch.pattern,
    blocks: draft.watch.pattern === 'custom' ? draft.watch.blocks : undefined,
  })
  const language = await setSetting(tx, 'language', draft.profile.language)
  const currentBackup = await getSetting(tx, 'backup')
  const backup = await setSetting(tx, 'backup', { ...currentBackup, autoDaily: draft.backup.autoDaily, reminderDays: draft.backup.reminderDays })
  const onboarding = await setSetting(tx, 'onboarding', onboardingSettingValue(completedAt, draft.templates.load))
  await clearDraft(tx, DRAFT_KEY)
  return { person, ship, assignment, watchSchedule, settings: { language, backup, onboarding } }
}

/**
 * Stores everything onboarding collected. Throws `OnboardingIncompleteError` (naming the step to
 * return to) when a step is invalid, and `AlreadyOnboardedError` when a person already exists;
 * in both cases nothing is written.
 */
export async function finishOnboarding(db: Database, draft: OnboardingDraft, now: () => string = nowIso): Promise<FinishResult> {
  const invalid = firstInvalidStep(draft)
  if (invalid) throw new OnboardingIncompleteError(invalid)
  const completedAt = now()
  return db.transaction((tx) => writeAll(tx, draft, completedAt))
}
