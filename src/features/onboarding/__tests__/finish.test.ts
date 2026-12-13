import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { clearDraft, loadDraft, saveDraft } from '@/data/autosave/drafts'
import type { Database } from '@/data/db/Database'
import { getAllSettings, getCurrentAssignment, getWatchScheduleForAssignment, listPersons, listShips } from '@/data/repositories'
import { makeTestDb } from '@/test/utils'

import { AlreadyOnboardedError, finishOnboarding, OnboardingIncompleteError, onboardingSettingValue, readLoadTemplates } from '../finish'
import { DRAFT_KEY, blocksFor, defaultDraft, repairDraft, type OnboardingDraft } from '../model'

const FIXED_NOW = '2026-12-12T08:00:00.000Z'

function completeDraft(patch: Partial<OnboardingDraft> = {}): OnboardingDraft {
  const base = defaultDraft()
  return {
    ...base,
    step: 'backup',
    furthest: 7,
    profile: { fullName: 'Test Officer', rank: 'Third Officer', language: 'fil' },
    ship: { name: ' MV Test Vessel ', imo: 'IMO 9074729', callSign: 'te st1', flag: 'Test Flag', shipType: 'Bulk carrier', mmsi: '123 456 789' },
    contract: { signOnDate: '2026-12-01', months: '9', plannedOverride: null },
    templates: { load: false },
    backup: { autoDaily: false, reminderDays: 14 },
    ...patch,
  }
}

let db: Database

beforeEach(async () => {
  db = await makeTestDb()
})

afterEach(async () => {
  await db.close()
})

describe('onboarding draft', () => {
  it('round-trips through drafts.ts and resumes at the saved step', async () => {
    const draft = completeDraft({ step: 'contract', furthest: 4 })
    await saveDraft(db, DRAFT_KEY, draft)
    const restored = repairDraft(await loadDraft(db, DRAFT_KEY))
    expect(restored).toEqual(draft)
    expect(restored.step).toBe('contract')
    await clearDraft(db, DRAFT_KEY)
    expect(await loadDraft(db, DRAFT_KEY)).toBeNull()
  })
})

describe('finishOnboarding', () => {
  it('creates the person, ship, current contract, watch schedule and settings, and clears the draft', async () => {
    const draft = completeDraft()
    await saveDraft(db, DRAFT_KEY, draft)

    const result = await finishOnboarding(db, draft, () => FIXED_NOW)

    const persons = await listPersons(db)
    expect(persons).toHaveLength(1)
    expect(persons[0]).toMatchObject({ fullName: 'Test Officer', rank: 'Third Officer' })

    const ships = await listShips(db)
    expect(ships).toHaveLength(1)
    expect(ships[0]).toMatchObject({ name: 'MV Test Vessel', imo: '9074729', callSign: 'TEST1', flag: 'Test Flag', shipType: 'Bulk carrier', mmsi: '123456789' })

    const assignment = await getCurrentAssignment(db, persons[0]!.id)
    expect(assignment).toMatchObject({ shipId: ships[0]!.id, rank: 'Third Officer', signOnDate: '2026-12-01', contractMonths: 9, plannedSignOffDate: '2027-09-01', isCurrent: true })
    const raw = await db.query<{ is_current: number }>('SELECT is_current FROM ship_assignment')
    expect(raw).toEqual([{ is_current: 1 }])

    const schedule = await getWatchScheduleForAssignment(db, assignment!.id)
    expect(schedule).toMatchObject({ pattern: '4-8', blocks: blocksFor('4-8', null) })

    const settings = await getAllSettings(db)
    expect(settings.language).toBe('fil')
    expect(settings.backup).toMatchObject({ autoDaily: false, reminderDays: 14, keep: 7 })
    expect(settings.onboarding.completedAt).toBe(FIXED_NOW)
    expect(readLoadTemplates(settings.onboarding)).toBe(false)

    expect(await loadDraft(db, DRAFT_KEY)).toBeNull()
    expect(result.assignment.id).toBe(assignment!.id)
  })

  it('stores custom watch hours, no-watch, blank optional fields and a hand-set sign-off', async () => {
    const custom = [
      { startMin: 300, endMin: 540 },
      { startMin: 1020, endMin: 1260 },
    ]
    const draft = completeDraft({
      ship: { name: 'MV Minimal', imo: '', callSign: '', flag: '', shipType: '', mmsi: '' },
      contract: { signOnDate: '2026-12-01', months: '6', plannedOverride: '2027-07-15' },
      watch: { pattern: 'custom', blocks: custom },
    })
    const result = await finishOnboarding(db, draft, () => FIXED_NOW)
    expect(result.ship).toMatchObject({ imo: null, callSign: null, flag: null, shipType: null, mmsi: null })
    expect(result.assignment.plannedSignOffDate).toBe('2027-07-15')
    expect((await getWatchScheduleForAssignment(db, result.assignment.id))?.blocks).toEqual(custom)

    const other = await makeTestDb()
    try {
      const none = await finishOnboarding(other, completeDraft({ watch: { pattern: 'none', blocks: [] }, contract: { signOnDate: '', months: '', plannedOverride: null } }))
      expect(none.watchSchedule).toMatchObject({ pattern: 'none', blocks: [] })
      expect(none.assignment).toMatchObject({ signOnDate: null, contractMonths: null, plannedSignOffDate: null, isCurrent: true })
    } finally {
      await other.close()
    }
  })

  it('refuses an incomplete draft before writing anything', async () => {
    const draft = completeDraft({ ship: { ...completeDraft().ship, name: '' } })
    await saveDraft(db, DRAFT_KEY, draft)
    await expect(finishOnboarding(db, draft)).rejects.toBeInstanceOf(OnboardingIncompleteError)
    await expect(finishOnboarding(db, draft)).rejects.toMatchObject({ step: 'ship' })
    expect(await listPersons(db)).toHaveLength(0)
    expect(await loadDraft(db, DRAFT_KEY)).not.toBeNull()
  })

  it('rolls everything back when a write fails part-way, keeping the draft', async () => {
    // Passes the step checks but is longer than the ship table accepts: the person is written first.
    const draft = completeDraft({ ship: { ...completeDraft().ship, name: 'M'.repeat(201) } })
    await saveDraft(db, DRAFT_KEY, draft)
    await expect(finishOnboarding(db, draft)).rejects.toThrow()
    expect(await listPersons(db)).toHaveLength(0)
    expect(await listShips(db)).toHaveLength(0)
    expect(await loadDraft(db, DRAFT_KEY)).not.toBeNull()
    expect((await getAllSettings(db)).onboarding.completedAt).toBeUndefined()
  })

  it('never creates a second person: a repeated or concurrent finish is refused and writes nothing', async () => {
    const draft = completeDraft()
    await saveDraft(db, DRAFT_KEY, draft)
    const results = await Promise.allSettled([finishOnboarding(db, draft), finishOnboarding(db, draft)])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((r) => r.status === 'rejected')
    expect(rejected && rejected.status === 'rejected' ? rejected.reason : null).toBeInstanceOf(AlreadyOnboardedError)
    await expect(finishOnboarding(db, draft)).rejects.toBeInstanceOf(AlreadyOnboardedError)
    expect(await listPersons(db)).toHaveLength(1)
    expect(await listShips(db)).toHaveLength(1)
  })

  it('reads the templates choice from either place it can be stored', () => {
    expect(readLoadTemplates({})).toBe(true)
    expect(readLoadTemplates(onboardingSettingValue(FIXED_NOW, false))).toBe(false)
    expect(readLoadTemplates({ draft: { loadTemplates: false } })).toBe(false)
  })
})
