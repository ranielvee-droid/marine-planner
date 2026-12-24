/**
 * Fictional sample data for screenshots and demos. Loaded only when the URL carries `?seed=demo`
 * (boot.ts `isSeedRequested`), in development and in production builds alike, so the screenshot
 * script can run against `vite preview`. Without the query it is never imported.
 *
 * Everything here is invented: "Sample Officer" on "MV Example Carrier". IMO 9074729 is a
 * check-digit-valid example number used throughout the docs, not a real ship of ours.
 * Phase 2 adds a profile, a next of kin, an agency and a principal, a bank account (fictional
 * number 000123456789), 15 certificate records (every category and status; see `DEMO_CERTIFICATES`),
 * two manual sea-service entries, a home-leave plan and code-drawn "SAMPLE" scans. The duty calendar
 * (schema v5) gets 8 job orders over this week and next (`demoJobOrders`); the navigation log (schema v6)
 * gets 7 worked results (`demoNavLogEntries`). The hours of rest are recorded to today (`demoRestWork`).
 * Idempotent: does nothing when a person already exists.
 */
import { type AttachmentFileStore, getDefaultAttachmentStore } from '@/data/attachments/store'
import { sha256Hex } from '@/data/backup/crypto'
import type { Database } from '@/data/db/Database'
import type { Executor } from '@/data/repositories/_shared'
import {
  addAttachment,
  assignmentsRepo,
  bankAccountsRepo,
  certificatesRepo,
  employersRepo,
  getFirstPerson,
  homeLeavePlansRepo,
  jobOrdersRepo,
  navLogRepo,
  restDaysRepo,
  nextOfKinRepo,
  personProfilesRepo,
  personsRepo,
  seaServiceEntriesRepo,
  settingsRepo,
  shipsRepo,
  watchSchedulesRepo,
  colregsQuizRepo,
  studyExamRepo,
  studyRepo,
} from '@/data/repositories'
import type { CertificateInput, JobOrderInput } from '@/domain/schemas'
import { type QuizAnswerLine, composeQuiz } from '@/domain/colregs/quiz'
import { type StudyCategory, type StudyQuestion, type StudyState, planToday, seededRandom, sessionToday } from '@/domain/study'
import { type ExamKind, type StudyExam, composeExam, emptyItems, examMinutes, examPool, markExam } from '@/domain/studyExam'
import { newId, nowIso } from '@/domain/ids'
import type { CertificateScanKind } from '@/domain/types'
import { addDaysYmd, addMonthsYmd, todayYmd } from '@/domain/ymd'
import { encodeAvatarPng, encodePlaceholderPng } from '@/lib/placeholderImage'
import { hasPin, setPin } from '@/data/security'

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

export interface SeedDeps {
  /** Where the placeholder scans go (default: the platform attachment store). `null` = no files. */
  attachmentStore?: AttachmentFileStore | null
  /** false = person, ship and contract only (`?seed=fresh`: empty registers). Default true. */
  meData?: boolean
}

/** Fictional profile (Phase 2). */
export const DEMO_PROFILE = {
  dateOfBirth: '1998-03-14',
  placeOfBirth: 'Sample City',
  nationality: 'Filipino',
  sex: 'Male',
  heightCm: 172,
  weightKg: 70,
  bloodType: 'O+',
  address: '1 Example Street, Sample City',
  mobile: '+63 900 000 0000',
  email: 'sample.officer@example.com',
  crewId: 'CREW-000000',
  coverallSize: 'L',
  boilersuitSize: 'L',
  shoeSize: '42',
} as const

export const DEMO_BANK_ACCOUNT_NUMBER = '000123456789'

/** Scans written for the demo: certificate key in `DEMO_CERTIFICATES` → kinds. */
const DEMO_SCANS: Record<string, readonly CertificateScanKind[]> = { passport: ['front', 'back'], coc: ['front'], medical: ['front'] }

type DemoCert = { key: string } & Omit<CertificateInput, 'personId'>

/**
 * About 14 current records plus one renewed one, relative to today (T):
 * expired: AFF (T−12 d, in renewal); expiring soon: COE (T+50 d, submitted to agency) and
 * medical (T+20 d); no expiry: yellow fever; renewal history: COC (old one superseded);
 * 6-month rule: passport (T+8 months: valid today, but under 6 months left at the planned sign-off).
 */
export function demoCertificates(today: string): DemoCert[] {
  const d = (days: number): string => addDaysYmd(today, days) ?? today
  const m = (months: number): string => addMonthsYmd(today, months) ?? today
  return [
    { key: 'passport', typeKey: 'passport', number: 'P0000000A', issuingAuthority: 'Example Foreign Affairs Office', placeOfIssue: 'Sample City', issueDate: m(-112), expiryDate: m(8) },
    { key: 'sirb', typeKey: 'sirb', number: 'SIRB-0000000', issuingAuthority: 'Example Maritime Authority', issueDate: m(-24), expiryDate: m(36), originalLocation: 'agency' },
    { key: 'visa', typeKey: 'visa_us_c1d', number: 'V00000000', issuingAuthority: 'Example Embassy', issueDate: m(-10), expiryDate: m(50) },
    { key: 'coc_old', typeKey: 'coc', number: 'COC-0000001', title: 'Officer in charge of a navigational watch', grade: 'OIC-NW, STCW II/1', issuingAuthority: 'Example Maritime Authority', issueDate: m(-64), expiryDate: m(-4) },
    { key: 'coc', typeKey: 'coc', number: 'COC-0000002', title: 'Officer in charge of a navigational watch', grade: 'OIC-NW, STCW II/1', issuingAuthority: 'Example Maritime Authority', issueDate: m(-28), expiryDate: m(32) },
    { key: 'coe', typeKey: 'coe', number: 'COE-0000000', issuingAuthority: 'Example Flag Administration', issueDate: m(-11), expiryDate: d(50), workflow: 'submitted_to_agency', originalLocation: 'agency' },
    { key: 'goc', typeKey: 'gmdss_goc', number: 'GOC-0000000', issuingAuthority: 'Example Maritime Authority', issueDate: m(-38), expiryDate: m(22) },
    { key: 'ecdis', typeKey: 'ecdis_generic', number: 'ECD-0000000', trainingCentre: 'Sample Maritime Training Centre', courseStartDate: m(-30), courseEndDate: addDaysYmd(m(-30), 4), issueDate: addDaysYmd(m(-30), 4), expiryDate: m(30) },
    { key: 'bt', typeKey: 'bt', number: 'BT-0000000', trainingCentre: 'Sample Maritime Training Centre', courseStartDate: m(-26), courseEndDate: addDaysYmd(m(-26), 9), issueDate: addDaysYmd(m(-26), 9), expiryDate: m(34) },
    { key: 'pscrb', typeKey: 'pscrb', number: 'PS-0000000', trainingCentre: 'Sample Maritime Training Centre', issueDate: m(-36), expiryDate: m(24) },
    { key: 'aff', typeKey: 'aff', number: 'AFF-0000000', trainingCentre: 'Sample Maritime Training Centre', issueDate: d(-12 - 5 * 365), expiryDate: d(-12), workflow: 'in_renewal' },
    { key: 'medical', typeKey: 'medical', number: 'MED-0000000', issuingAuthority: 'Example Medical Clinic', issueDate: d(20 - 365), expiryDate: d(20) },
    { key: 'yellow_fever', typeKey: 'yellow_fever', number: 'YF-0000000', issuingAuthority: 'Example Health Office', issueDate: m(-60), noExpiry: true, originalLocation: 'home' },
    { key: 'drug_test', typeKey: 'drug_alcohol_test', number: 'DAT-0000000', issuingAuthority: 'Example Medical Clinic', issueDate: d(-40), expiryDate: d(325) },
    { key: 'company', typeKey: 'familiarisation', number: 'FAM-0000000', customType: 'Example Shipping safety induction', trainingCentre: 'Example Shipping Co. Ltd.', issueDate: d(-48), expiryDate: m(22) },
  ]
}

type DemoJob = Omit<JobOrderInput, 'personId' | 'assignmentId' | 'due' | 'start'> & {
  /** Days from today and the time on the ship's clock (UTC in the demo); null time = the whole day. */
  due: [days: number, time: string | null]
  start?: [days: number, time: string | null]
  doneAtDays?: number
}

/**
 * Eight fictional job orders around today (T), on the demo's ship clock (UTC): one overdue (T−1 16:00),
 * one in progress (started T−2, due T+2), one done (T−1), one with a reminder and high priority (T+1),
 * one due today with no time, and three more over this week and next.
 */
export function demoJobOrders(): DemoJob[] {
  return [
    { title: 'Check the pilot ladder and its securing points', givenBy: 'Chief Mate', due: [-1, '16:00'], details: 'Sample job: inspect the steps, side ropes and shackles, and note anything worn.' },
    { title: 'Correct the charts from the latest Notices to Mariners', givenBy: 'Master', status: 'in_progress', start: [-2, '09:00'], due: [2, '17:00'], details: 'Sample job: the weekly corrections for the charts in use on this voyage.' },
    { title: 'Test the bridge internal telephones', givenBy: 'Chief Mate', status: 'done', due: [-1, '10:00'], doneAtDays: -1 },
    { title: 'Prepare the passage plan for the next port', givenBy: 'Master', due: [1, '15:00'], reminder: 'hour_before', priority: 'high', details: 'Sample job: berth to berth, with the pilot boarding area and the reporting points.' },
    { title: 'Update the bridge notice board', givenBy: 'Master', due: [0, null] },
    { title: 'Check the navigation lights and the spare lamps', givenBy: 'Chief Mate', due: [3, '10:00'] },
    { title: 'Hand over the GMDSS log for review', givenBy: 'Master', due: [5, '09:00'], reminder: 'at_due' },
    { title: 'Prepare the briefing for the monthly drill', givenBy: 'Chief Mate', due: [8, '14:00'], notes: 'Sample note: ask the Bosun for the muster list.' },
  ]
}

async function seedJobOrders(tx: Executor, personId: string, assignmentId: string, today: string, now: string): Promise<void> {
  const at = (days: number, time: string | null) => ({ date: addDaysYmd(today, days) ?? today, time, offsetMinutes: 0 })
  for (const { due, start, doneAtDays, ...job } of demoJobOrders()) {
    const doneAt = doneAtDays === undefined ? undefined : `${addDaysYmd(today, doneAtDays) ?? today}T09:30:00.000Z`
    await jobOrdersRepo.create(tx, { ...job, personId, assignmentId, due: at(...due), start: start ? at(...start) : null, doneAt }, () => now)
  }
}

/**
 * A fictional hours of rest record from the day after signing on to today: the 4-8 watch, some day work, two
 * port days on 6-on 6-off, one day with too little rest and one day left out (15 days ago).
 */
export function demoRestWork(daysAgo: number): { work: { startMin: number; endMin: number }[]; comment?: string } | null {
  const h = (...spans: [number, number][]) => spans.map(([a, b]) => ({ startMin: a * 60, endMin: b * 60 }))
  if (daysAgo === 15) return null
  if (daysAgo === 19 || daysAgo === 20) return { work: h([0, 6], [12, 18]), comment: 'Sample: cargo watch in port.' }
  if (daysAgo === 9) return { work: h([4, 12], [13, 20]), comment: 'Sample: arrival stations and cargo survey.' }
  if (daysAgo > 0 && daysAgo % 3 === 1) return { work: h([4, 8], [9, 11.5], [16, 20]) }
  return { work: h([4, 8], [16, 20]) }
}

async function seedRestDays(tx: Executor, personId: string, assignmentId: string, today: string, now: () => string): Promise<void> {
  const days = Array.from({ length: 45 }, (_, i) => 44 - i).flatMap((ago) => {
    const sample = demoRestWork(ago)
    return sample ? [{ personId, assignmentId, day: addDaysYmd(today, -ago) ?? today, offsetMinutes: 0, ...sample }] : []
  })
  await restDaysRepo.fill(tx, days, now)
}

/**
 * Seven fictional navigation log entries (schema v6): a Sun sight, two star sights, a four-star fix, and
 * gyro errors by Sun azimuth, by amplitude and by Jupiter. They are the navigation core's own worked
 * examples (`buildDemoLogEntries`), so their figures were checked against an independent ephemeris.
 */
async function demoNavLogEntries() {
  const [astro, { buildDemoLogEntries }] = await Promise.all([import('@/lib/astro'), import('@/features/navigation/demoLog')])
  return buildDemoLogEntries(astro)
}

async function writeScan(store: AttachmentFileStore | null, lines: readonly string[]): Promise<{ id: string; bytes: Uint8Array; sha256: string } | null> {
  return writeFileBytes(store, encodePlaceholderPng({ width: 640, height: 400, lines }))
}

async function writeFileBytes(store: AttachmentFileStore | null, bytes: Uint8Array): Promise<{ id: string; bytes: Uint8Array; sha256: string } | null> {
  if (!store) return null
  const id = newId()
  await store.write(id, bytes)
  return { id, bytes, sha256: await sha256Hex(bytes) }
}

/** The officer's own sample questions, and a sample month of answers given by the study rules themselves. */
const DEMO_QUESTIONS = [
  { category: 'navigation', prompt: 'Sample: at which waypoint do we call the VTS on this route?', answer: 'Waypoint 7, on channel 12', wrong: [], explanation: 'Sample note: it is also marked on the passage plan.' },
  { category: 'cargo', prompt: 'Sample: what is the tank top limit of hold 3?', answer: '20 t/m²', wrong: ['12 t/m²', '15 t/m²', '25 t/m²'], reference: 'Sample ship’s loading manual' },
] as const

const DEMO_EXAMS: readonly { ago: number; kind: ExamKind; category: StudyCategory | null; sure: number; minutes: number }[] = [
  { ago: 24, kind: 'short', category: null, sure: 0.55, minutes: 45 },
  { ago: 15, kind: 'full', category: null, sure: 0.62, minutes: 81 },
  { ago: 9, kind: 'subject', category: 'colregs', sure: 0.8, minutes: 22 },
  { ago: 3, kind: 'full', category: null, sure: 0.76, minutes: 74 },
]

export async function seedStudy(tx: Executor, personId: string, today: string, bank: readonly StudyQuestion[], now: () => string): Promise<void> {
  const own: StudyQuestion[] = []
  for (const q of DEMO_QUESTIONS) own.push(await studyRepo.save(tx, personId, { ...q, wrong: [...q.wrong] }, now))
  const questions = [...own, ...bank]
  const states = new Map<string, StudyState>()
  const chance = seededRandom(3)
  // Some days off, some short days, and nothing yet today: Home and the overview then show questions to do.
  for (let ago = 27; ago >= 1; ago--) {
    if (ago % 7 === 3 || ago === 12) continue
    const day = addDaysYmd(today, -ago) ?? today
    for (const question of sessionToday(planToday(questions, states, day, 6), ago).slice(0, 7 + Math.floor(chance() * 14))) {
      const { state } = await studyRepo.record(tx, personId, question, chance() < 0.78 ? 'right' : 'wrong', day, now)
      states.set(question.id, state)
    }
  }
  // Four mock exams, the scores rising.
  const pool = examPool(questions, states)
  const byId = new Map(questions.map((q) => [q.id, q]))
  const exams: StudyExam[] = []
  for (const { ago, kind, category, sure, minutes } of DEMO_EXAMS) {
    const day = addDaysYmd(today, -ago) ?? today
    const paper = composeExam(pool, kind, category, exams, ago)
    const startedAt = Date.parse(`${day}T12:00:00.000Z`)
    const items = emptyItems(paper).map((item, i) => {
      const question = paper[i]!
      const left = i >= paper.length - (sure < 0.6 ? 2 : 0)
      return { ...item, picked: left ? null : chance() < sure ? question.answer : question.wrong[0]!, marked: chance() < 0.1 }
    })
    const exam = await studyExamRepo.start(tx, personId, { kind, category, seed: ago, passMark: 70, minutes: examMinutes(paper.length), day, startedAt, items }, now)
    const marked = markExam(exam, byId, startedAt + minutes * 60_000)
    await studyExamRepo.finish(tx, personId, marked, now)
    exams.push(marked)
  }
}

/** Five rounds of the picture quiz, better from round to round. */
async function seedColregsQuiz(tx: Executor, personId: string, today: string, now: () => string): Promise<void> {
  const answers: QuizAnswerLine[] = []
  const chance = seededRandom(17)
  for (const [round, ago] of [16, 11, 8, 5, 2].entries()) {
    const day = addDaysYmd(today, -ago) ?? today
    for (const question of composeQuiz(null, answers, round + 1)) {
      const answer = { topic: question.topic, item: question.item, right: chance() < 0.6 + round * 0.09, day }
      await colregsQuizRepo.add(tx, personId, answer, now)
      answers.push(answer)
    }
  }
}

async function seedMe(tx: Executor, personId: string, assignmentId: string, today: string, scans: Map<string, { id: string; bytes: Uint8Array; sha256: string }>): Promise<void> {
  const photo = scans.get('photo')
  if (photo) {
    await addAttachment(tx, { id: photo.id, ownerTable: 'person', ownerId: personId, kind: 'photo', fileName: 'photo.png', mime: 'image/png', sizeBytes: photo.bytes.length, sha256: photo.sha256 })
  }
  await personProfilesRepo.upsert(tx, personId, { ...DEMO_PROFILE, photoAttachmentId: photo?.id ?? null })
  await nextOfKinRepo.create(tx, { personId, name: 'Sample Relative', relationship: 'Mother', address: '1 Example Street, Sample City', phone: '+63 900 000 0001' })
  await employersRepo.create(tx, {
    personId,
    kind: 'agency',
    name: 'Example Manning Agency Inc.',
    address: '2 Example Avenue, Sample City',
    contactPerson: 'Sample Crewing Officer',
    phone: '+63 2 0000 0000',
    email: 'crewing@example.com',
  })
  await employersRepo.create(tx, { personId, kind: 'principal', name: 'Example Shipping Co. Ltd.', address: '3 Harbour Road, Example Port', contactPerson: 'Sample Fleet Manager', email: 'fleet@example.com' })
  await bankAccountsRepo.create(tx, {
    personId,
    bankName: 'Example Bank',
    accountName: DEMO_PERSON.fullName,
    accountNumber: DEMO_BANK_ACCOUNT_NUMBER,
    branch: 'Sample City Main',
    swift: 'EXMPPHM1',
    allotmentNotes: 'Sample allotment: 80% monthly to the home account.',
  })

  const ids = new Map<string, string>()
  for (const { key, ...input } of demoCertificates(today)) ids.set(key, (await certificatesRepo.create(tx, { ...input, personId })).id)
  const oldCoc = ids.get('coc_old')
  const newCoc = ids.get('coc')
  if (oldCoc && newCoc) await certificatesRepo.update(tx, oldCoc, { supersededById: newCoc })
  for (const [key, kinds] of Object.entries(DEMO_SCANS)) {
    const ownerId = ids.get(key)
    if (!ownerId) continue
    for (const kind of kinds) {
      const scan = scans.get(`${key}:${kind}`)
      if (!scan) continue
      await addAttachment(tx, { id: scan.id, ownerTable: 'certificate', ownerId, kind, fileName: `${key}-${kind}.png`, mime: 'image/png', sizeBytes: scan.bytes.length, sha256: scan.sha256 })
    }
  }

  await seaServiceEntriesRepo.create(tx, {
    personId,
    vesselName: 'MV Sample Trader',
    vesselType: 'Bulk carrier',
    flag: 'Example Flag',
    company: 'Example Shipping Co. Ltd.',
    grt: 32500,
    kw: 9480,
    rank: 'Deck Cadet',
    signOnDate: addMonthsYmd(today, -36),
    signOffDate: addMonthsYmd(today, -26),
  })
  await seaServiceEntriesRepo.create(tx, {
    personId,
    vesselName: 'MV Example Star',
    vesselType: 'Container ship',
    flag: 'Example Flag',
    company: 'Example Shipping Co. Ltd.',
    grt: 41000,
    kw: 21000,
    rank: 'Third Officer',
    signOnDate: addMonthsYmd(today, -15),
    signOffDate: addMonthsYmd(today, -6),
  })

  const contract = await assignmentsRepo.require(tx, assignmentId)
  const leaveStart = contract.plannedSignOffDate ? addDaysYmd(contract.plannedSignOffDate, 1) : null
  await homeLeavePlansRepo.create(tx, {
    personId,
    assignmentId,
    leaveStartDate: leaveStart,
    plannedLeaveDays: 60,
    targetJoiningDate: leaveStart ? addDaysYmd(leaveStart, 75) : null,
    notes: 'Sample plan: medical check before joining.',
  })
  // Demo only: the owner's real target has no default (owner decision).
  await settingsRepo.patch(tx, 'seaService', { targetMonths: 12 })
}

export async function seedDemo(db: Database, now: () => string = nowIso, deps: SeedDeps = {}): Promise<SeedResult> {
  if (await getFirstPerson(db)) return { seeded: false }
  const meData = deps.meData !== false
  const store = !meData ? null : deps.attachmentStore === undefined ? getDefaultAttachmentStore() : deps.attachmentStore
  // Files first, rows second: a failed transaction leaves only orphan files (cleanupOrphans removes them).
  const scans = new Map<string, { id: string; bytes: Uint8Array; sha256: string }>()
  // A neutral head-and-shoulders silhouette: square, so the app's circle crop and the CV box both fit.
  const photo = await writeFileBytes(store, encodeAvatarPng())
  if (photo) scans.set('photo', photo)
  const scanSpecs: Array<[string, string[]]> = []
  for (const [key, kinds] of Object.entries(DEMO_SCANS)) for (const kind of kinds) scanSpecs.push([`${key}:${kind}`, ['SAMPLE', `${key.toUpperCase()} ${kind.toUpperCase()}`]])
  for (const [key, lines] of scanSpecs) {
    const scan = await writeScan(store, lines)
    if (scan) scans.set(key, scan)
  }
  // The navigation log's fictional entries are worked by the navigation core, loaded lazily like the tools do.
  const navEntries = meData ? await demoNavLogEntries() : []
  const bank = meData ? (await import('@/features/study/bank')).BANK : []
  await db.transaction(async (tx) => {
    const person = await personsRepo.create(tx, { ...DEMO_PERSON })
    const ship = await shipsRepo.create(tx, { ...DEMO_SHIP, grt: 32000, kw: 9000 })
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
    if (meData) {
      await seedMe(tx, person.id, assignment.id, today, scans)
      await seedJobOrders(tx, person.id, assignment.id, today, now())
      await seedRestDays(tx, person.id, assignment.id, today, now)
      await seedStudy(tx, person.id, today, bank, now)
      await seedColregsQuiz(tx, person.id, today, now)
      for (const entry of navEntries) await navLogRepo.create(tx, { ...entry, personId: person.id, assignmentId: assignment.id }, now)
      // Demo only: a bridge height of eye so the tools open ready to use.
      await settingsRepo.patch(tx, 'navigation', { heightOfEyeM: 18 })
    }
    await settingsRepo.patch(tx, 'onboarding', { completedAt: now() })
  })
  return { seeded: true }
}

/**
 * Demo-only PIN for the lock screenshots (`?seed=demo&lock=app|me`): a forced lock with no PIN
 * stored shows "No PIN is set" instead of the keypad. Set only when no PIN exists, only in the
 * demo, and documented in docs/integration-notes/phase1-summary-input.md.
 */
export const DEMO_PIN = '1357'

/** True when the URL asks for a forced lock as well as the demo seed. */
export function isDemoLockRequested(search: string): boolean {
  try {
    const params = new URLSearchParams(search)
    return params.get('seed') === 'demo' && (params.get('lock') ?? '').trim() !== ''
  } catch {
    return false
  }
}

export async function seedDemoPin(deps: { hasPin: () => Promise<boolean>; setPin: (pin: string) => Promise<void> } = { hasPin, setPin }): Promise<boolean> {
  if (await deps.hasPin()) return false
  await deps.setPin(DEMO_PIN)
  return true
}
