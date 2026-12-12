/**
 * Fictional sample data for screenshots and demos. Loaded only when the URL carries `?seed=demo`
 * (boot.ts `isSeedRequested`), in development and in production builds alike, so the screenshot
 * script can run against `vite preview`. Without the query it is never imported.
 *
 * Everything here is invented: "Sample Officer" on "MV Example Carrier". IMO 9074729 is a
 * check-digit-valid example number used throughout the docs, not a real ship of ours.
 * Idempotent: does nothing when a person already exists.
 */
import type { Database } from '@/data/db/Database'
import { assignmentsRepo, getFirstPerson, personsRepo, settingsRepo, shipsRepo, watchSchedulesRepo } from '@/data/repositories'
import { nowIso } from '@/domain/ids'
import { addDaysYmd, todayYmd } from '@/domain/ymd'
import { readInitialTheme } from '@/design/theme'

export const DEMO_PERSON = { fullName: 'Sample Officer', rank: 'Third Officer' } as const
export const DEMO_SHIP = {
  name: 'MV Example Carrier',
  imo: '9074729',
  callSign: 'XMPL1',
  flag: 'Example Flag',
  shipType: 'Bulk carrier',
  mmsi: '000000000',
} as const

export interface SeedResult {
  seeded: boolean
}

export async function seedDemo(db: Database, now: () => string = nowIso): Promise<SeedResult> {
  if (await getFirstPerson(db)) return { seeded: false }
  await db.transaction(async (tx) => {
    const person = await personsRepo.create(tx, { ...DEMO_PERSON })
    const ship = await shipsRepo.create(tx, { ...DEMO_SHIP })
    const today = todayYmd(new Date(now()), 'utc')
    const assignment = await assignmentsRepo.create(tx, {
      personId: person.id,
      shipId: ship.id,
      rank: DEMO_PERSON.rank,
      signOnDate: addDaysYmd(today, -45),
      contractMonths: 6,
      isCurrent: true,
    })
    await watchSchedulesRepo.upsert(tx, { assignmentId: assignment.id, pattern: '4-8' })
    await settingsRepo.patch(tx, 'onboarding', { completedAt: now() })
    // Keep the theme the page was opened with (screenshot runs set the localStorage mirror).
    const mirror = readInitialTheme()
    if (mirror !== 'auto') await settingsRepo.set(tx, 'theme', mirror)
  })
  return { seeded: true }
}
