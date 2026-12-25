/**
 * Domain types for Seafarer Assistant (docs/architecture.md §4.3, §4.4).
 *
 * Two shapes exist for every stored entity:
 * - the domain object (camelCase, booleans as booleans, JSON columns parsed), which is
 *   what repositories accept and return;
 * - the `*Row` type (snake_case, exactly as stored in SQLite), which is what backups carry
 *   in `data.json` and what the mappers in `src/data/repositories/*` translate.
 *
 * Dates: ISO 8601 UTC strings (`2026-12-12T15:04:05.000Z`); dates-only as `YYYY-MM-DD`.
 */

/** ISO 8601 date-time in UTC, e.g. `2026-12-12T15:04:05.000Z`. */
export type IsoDateTime = string
/** Calendar date as `YYYY-MM-DD`. */
export type Ymd = string


export const LANGUAGES = ['en', 'fil'] as const
export type Language = (typeof LANGUAGES)[number]

export interface Timestamps {
  createdAt: IsoDateTime
  updatedAt: IsoDateTime
}

// ---------------------------------------------------------------------------
// person
// ---------------------------------------------------------------------------

export interface Person extends Timestamps {
  id: string
  fullName: string
  /** Free text, e.g. "Third Officer". */
  rank: string
}

export interface PersonRow {
  id: string
  full_name: string
  rank: string
  created_at: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// ship
// ---------------------------------------------------------------------------

export interface Ship extends Timestamps {
  id: string
  name: string
  imo: string | null
  callSign: string | null
  flag: string | null
  shipType: string | null
  mmsi: string | null
  /** Gross tonnage (schema v2); used by sea service and the CV. */
  grt: number | null
  /** Main engine power in kW (schema v2). */
  kw: number | null
}

export interface ShipRow {
  id: string
  name: string
  imo: string | null
  call_sign: string | null
  flag: string | null
  ship_type: string | null
  mmsi: string | null
  grt: number | null
  kw: number | null
  created_at: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// ship_assignment (one contract)
// ---------------------------------------------------------------------------

export interface ShipAssignment extends Timestamps {
  id: string
  personId: string
  shipId: string
  rank: string
  signOnDate: Ymd | null
  contractMonths: number | null
  /** Derived from signOnDate + contractMonths unless set by hand. */
  plannedSignOffDate: Ymd | null
  /** Actual sign-off date. */
  signOffDate: Ymd | null
  isCurrent: boolean
  notes: string | null
}

export interface ShipAssignmentRow {
  id: string
  person_id: string
  ship_id: string
  rank: string
  sign_on_date: string | null
  contract_months: number | null
  planned_sign_off_date: string | null
  sign_off_date: string | null
  is_current: number
  notes: string | null
  created_at: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// watch_schedule
// ---------------------------------------------------------------------------

export const WATCH_PATTERNS = ['4-8', '8-12', '12-4', 'custom', 'none'] as const
export type WatchPattern = (typeof WATCH_PATTERNS)[number]

/** A watch block in minutes from midnight; `endMin` is exclusive and at most 1440. */
export interface WatchBlock {
  startMin: number
  endMin: number
}

export interface WatchSchedule extends Timestamps {
  id: string
  assignmentId: string
  pattern: WatchPattern
  blocks: WatchBlock[]
}

export interface WatchScheduleRow {
  id: string
  assignment_id: string
  pattern: string
  blocks_json: string
  created_at: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// app_setting
// ---------------------------------------------------------------------------

export interface AppSetting {
  key: string
  valueJson: string
  updatedAt: IsoDateTime
}

export interface AppSettingRow {
  key: string
  value_json: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// error_log
// ---------------------------------------------------------------------------

export const ERROR_LEVELS = ['error', 'warn', 'info'] as const
export type ErrorLevel = (typeof ERROR_LEVELS)[number]

export interface ErrorLogEntry {
  id: number
  at: IsoDateTime
  level: ErrorLevel
  source: string | null
  message: string
  stack: string | null
  context: Record<string, unknown> | null
}

export interface ErrorLogRow {
  id: number
  at: string
  level: string
  source: string | null
  message: string
  stack: string | null
  context_json: string | null
}

// ---------------------------------------------------------------------------
// backup_log
// ---------------------------------------------------------------------------

export const BACKUP_KINDS = ['auto', 'manual', 'pre-restore', 'restore'] as const
export type BackupKind = (typeof BACKUP_KINDS)[number]

export interface BackupLogEntry {
  id: string
  at: IsoDateTime
  kind: BackupKind
  fileName: string | null
  sizeBytes: number | null
  encrypted: boolean
  ok: boolean
  message: string | null
}

export interface BackupLogRow {
  id: string
  at: string
  kind: string
  file_name: string | null
  size_bytes: number | null
  encrypted: number
  ok: number
  message: string | null
}

// ---------------------------------------------------------------------------
// attachment (files live outside the database; this is metadata only)
// ---------------------------------------------------------------------------

export interface Attachment {
  id: string
  /** Table of the owning row, e.g. `ship`. */
  ownerTable: string
  ownerId: string
  /** Free classification, e.g. `document`, `photo`. */
  kind: string
  fileName: string
  mime: string
  sizeBytes: number | null
  sha256: string | null
  createdAt: IsoDateTime
}

export interface AttachmentRow {
  id: string
  owner_table: string
  owner_id: string
  kind: string
  file_name: string
  mime: string
  size_bytes: number | null
  sha256: string | null
  created_at: string
}

// ---------------------------------------------------------------------------
// Phase 2 (schema v2): the Me section
// ---------------------------------------------------------------------------

/** Personal details, one row per person (1:1 with `person`). */
export interface PersonProfile extends Timestamps {
  id: string
  personId: string
  dateOfBirth: Ymd | null
  placeOfBirth: string | null
  nationality: string | null
  /** Free text as the owner writes it (e.g. "Male"); the form offers choices. */
  sex: string | null
  heightCm: number | null
  weightKg: number | null
  bloodType: string | null
  /** `attachment.id` of the profile photo (owner_table 'person', kind 'photo'). */
  photoAttachmentId: string | null
  address: string | null
  mobile: string | null
  email: string | null
  /** Crew ID / employee number. */
  crewId: string | null
  coverallSize: string | null
  boilersuitSize: string | null
  shoeSize: string | null
}

export interface PersonProfileRow {
  id: string
  person_id: string
  date_of_birth: string | null
  place_of_birth: string | null
  nationality: string | null
  sex: string | null
  height_cm: number | null
  weight_kg: number | null
  blood_type: string | null
  photo_attachment_id: string | null
  address: string | null
  mobile: string | null
  email: string | null
  crew_id: string | null
  coverall_size: string | null
  boilersuit_size: string | null
  shoe_size: string | null
  created_at: string
  updated_at: string
}

export interface NextOfKin extends Timestamps {
  id: string
  personId: string
  name: string
  relationship: string | null
  address: string | null
  phone: string | null
  phoneAlt: string | null
  email: string | null
  /** The first contact; at most one per person. */
  isPrimary: boolean
  notes: string | null
}

export interface NextOfKinRow {
  id: string
  person_id: string
  name: string
  relationship: string | null
  address: string | null
  phone: string | null
  phone_alt: string | null
  email: string | null
  is_primary: number
  notes: string | null
  created_at: string
  updated_at: string
}

export const EMPLOYER_KINDS = ['agency', 'principal'] as const
/** `agency` = manning agency; `principal` = principal / shipping company. */
export type EmployerKind = (typeof EMPLOYER_KINDS)[number]

export interface Employer extends Timestamps {
  id: string
  personId: string
  kind: EmployerKind
  name: string
  address: string | null
  contactPerson: string | null
  phone: string | null
  email: string | null
  notes: string | null
}

export interface EmployerRow {
  id: string
  person_id: string
  kind: string
  name: string
  address: string | null
  contact_person: string | null
  phone: string | null
  email: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

/** Bank / allotment details. Stored in clear (masking is display-only, see the brief). */
export interface BankAccount extends Timestamps {
  id: string
  personId: string
  bankName: string
  accountName: string | null
  accountNumber: string | null
  branch: string | null
  swift: string | null
  allotmentNotes: string | null
  isPrimary: boolean
}

export interface BankAccountRow {
  id: string
  person_id: string
  bank_name: string
  account_name: string | null
  account_number: string | null
  branch: string | null
  swift: string | null
  allotment_notes: string | null
  is_primary: number
  created_at: string
  updated_at: string
}

export const CERTIFICATE_CATEGORIES = ['identity', 'competency', 'stcw', 'medical', 'company', 'other'] as const
export type CertificateCategory = (typeof CERTIFICATE_CATEGORIES)[number]

/** Stored workflow flag shown beside the computed status (lead interpretation 2). */
export const CERTIFICATE_WORKFLOWS = ['none', 'in_renewal', 'submitted_to_agency'] as const
export type CertificateWorkflow = (typeof CERTIFICATE_WORKFLOWS)[number]

export const ORIGINAL_LOCATIONS = ['with_me', 'agency', 'home', 'other'] as const
export type OriginalLocation = (typeof ORIGINAL_LOCATIONS)[number]

/** Attachment kinds used for certificate scans (`attachment.owner_table = 'certificate'`). */
export const CERTIFICATE_SCAN_KINDS = ['front', 'back', 'pdf'] as const
export type CertificateScanKind = (typeof CERTIFICATE_SCAN_KINDS)[number]

export interface Certificate extends Timestamps {
  id: string
  personId: string
  /** Preset key from `domain/certificatePresets.ts`, or null for a custom type. */
  typeKey: string | null
  /** Label of a custom type (used when `typeKey` is null). */
  customType: string | null
  category: CertificateCategory
  /** Document / certificate number. Required by the form; may be '' in a draft. */
  number: string
  /** Full official title as printed. */
  title: string | null
  issuingAuthority: string | null
  placeOfIssue: string | null
  trainingCentre: string | null
  courseStartDate: Ymd | null
  courseEndDate: Ymd | null
  issueDate: Ymd | null
  expiryDate: Ymd | null
  /** "No expiry": always valid, `expiryDate` is ignored (stored null). */
  noExpiry: boolean
  revalidationDate: Ymd | null
  /** Grade / capacity / limitations. */
  grade: string | null
  workflow: CertificateWorkflow
  originalLocation: OriginalLocation
  /** Free text when `originalLocation` is 'other'. */
  originalLocationNote: string | null
  /** Set when this record was renewed: the id of the newer record. Superseded records raise no alerts. */
  supersededById: string | null
  notes: string | null
}

export interface CertificateRow {
  id: string
  person_id: string
  type_key: string | null
  custom_type: string | null
  category: string
  number: string
  title: string | null
  issuing_authority: string | null
  place_of_issue: string | null
  training_centre: string | null
  course_start_date: string | null
  course_end_date: string | null
  issue_date: string | null
  expiry_date: string | null
  no_expiry: number
  revalidation_date: string | null
  grade: string | null
  workflow: string
  original_location: string
  original_location_note: string | null
  superseded_by_id: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

/** Manual sea service (time served before the app, or not entered as a contract). */
export interface SeaServiceEntry extends Timestamps {
  id: string
  personId: string
  vesselName: string
  vesselType: string | null
  flag: string | null
  company: string | null
  grt: number | null
  kw: number | null
  rank: string
  signOnDate: Ymd | null
  signOffDate: Ymd | null
  notes: string | null
}

export interface SeaServiceEntryRow {
  id: string
  person_id: string
  vessel_name: string
  vessel_type: string | null
  flag: string | null
  company: string | null
  grt: number | null
  kw: number | null
  rank: string
  sign_on_date: string | null
  sign_off_date: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

/** Home-leave planner (lead interpretation 5): per person, optionally tied to a contract. */
export interface HomeLeavePlan extends Timestamps {
  id: string
  personId: string
  /** The contract the leave follows; null = not tied to one. Cleared if that contract is deleted. */
  assignmentId: string | null
  leaveStartDate: Ymd | null
  plannedLeaveDays: number | null
  /** Explicit end of leave; when null, `leaveStartDate + plannedLeaveDays - 1` applies. */
  leaveEndDate: Ymd | null
  targetJoiningDate: Ymd | null
  notes: string | null
}

export interface HomeLeavePlanRow {
  id: string
  person_id: string
  assignment_id: string | null
  leave_start_date: string | null
  planned_leave_days: number | null
  leave_end_date: string | null
  target_joining_date: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// job_order (schema v5): the duty calendar
// ---------------------------------------------------------------------------

export const JOB_ORDER_STATUSES = ['to_do', 'in_progress', 'done'] as const
export type JobOrderStatus = (typeof JOB_ORDER_STATUSES)[number]

/** When the reminder notification fires, relative to the due time. */
export const JOB_ORDER_REMINDERS = ['none', 'at_due', 'hour_before', 'day_before'] as const
export type JobOrderReminder = (typeof JOB_ORDER_REMINDERS)[number]

export const JOB_ORDER_PRIORITIES = ['normal', 'high'] as const
export type JobOrderPriority = (typeof JOB_ORDER_PRIORITIES)[number]

/**
 * A moment in ship's time, stored as the UTC instant plus the zone offset the ship kept when it was
 * entered (so "14:00 at UTC+08:00" can be shown as it was given after the clocks change). Without a time
 * (`hasTime: false`) it is a whole ship's day: `at` is 00:00 of that day at `offsetMinutes`.
 */
export interface ShipMoment {
  /** ISO 8601 UTC instant. */
  at: IsoDateTime
  /** Ship's clock offset from UTC (minutes) when it was entered. */
  offsetMinutes: number
  hasTime: boolean
}

/**
 * A job order: a job given to the officer (by the Chief Mate or Master) with a due date and a status.
 * It belongs to the person and to the contract that was current when it was given (`assignmentId`), so
 * the calendar shows the jobs of the ship the officer is on; the link is cleared if the contract is
 * deleted, never the job.
 */
export interface JobOrder extends Timestamps {
  id: string
  personId: string
  assignmentId: string | null
  title: string
  details: string | null
  /** Free text: "Chief Mate", "Master". */
  givenBy: string | null
  start: ShipMoment | null
  due: ShipMoment
  status: JobOrderStatus
  doneAt: IsoDateTime | null
  notes: string | null
  reminder: JobOrderReminder
  priority: JobOrderPriority
}

export interface JobOrderRow {
  id: string
  person_id: string
  assignment_id: string | null
  title: string
  details: string | null
  given_by: string | null
  start_at: string | null
  start_offset_min: number | null
  start_has_time: number
  due_at: string
  due_offset_min: number
  due_has_time: number
  status: string
  done_at: string | null
  notes: string | null
  reminder: string
  priority: string
  created_at: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// nav_log (schema v6): the navigation log
// ---------------------------------------------------------------------------

/** What a log entry holds: a sight (LOP), a fix, or a gyro error by Sun azimuth, amplitude or another body. */
export const NAV_LOG_KINDS = ['sight', 'fix', 'sunAzimuth', 'amplitude', 'bodyAzimuth', 'noon', 'polaris'] as const
export type NavLogKind = (typeof NAV_LOG_KINDS)[number]

/** One working step as the navigation core returns it (`src/lib/astro/steps.ts`). */
export interface NavLogStep {
  key: string
  label: string
  value: string
  num?: number
  unit?: string
  /** The working section it belongs to ('corrections', 'almanac', ...), for display. */
  group?: string
}

/** A key figure of a saved result: degrees, nautical miles, a name ("toward", "LOW"). */
export type NavLogValue = number | string | boolean | null

/**
 * A saved navigation result. Angles are decimal degrees (north and east positive), distances nautical
 * miles. `inputs` keeps what was entered so a saved sight can be reduced again in a fix.
 */
export interface NavLogEntry extends Timestamps {
  id: string
  personId: string | null
  assignmentId: string | null
  kind: NavLogKind
  /** UTC instant of the observation (the fix time for a fix). */
  observedAt: IsoDateTime
  lat: number | null
  lon: number | null
  /** Body id of the navigation core ('sun', 'star:Sirius'); null for a fix. */
  body: string | null
  inputs: Record<string, unknown>
  results: Record<string, NavLogValue>
  steps: NavLogStep[]
  warnings: string[]
  notes: string | null
}

export interface NavLogRow {
  id: string
  person_id: string | null
  assignment_id: string | null
  kind: string
  observed_at: string
  lat: number | null
  lon: number | null
  body: string | null
  inputs_json: string
  results_json: string
  steps_json: string
  warnings_json: string
  notes: string | null
  created_at: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// rest_day (schema v7): the hours of rest record
// ---------------------------------------------------------------------------

/** One recorded ship's day: its work, in minutes from 00:00 at `offsetMinutes`; the rest of the day is rest. */
export interface RestDay extends Timestamps {
  id: string
  personId: string
  assignmentId: string | null
  day: Ymd
  offsetMinutes: number
  /** null: the stored work cannot be read; the day counts as not recorded. */
  work: WatchBlock[] | null
  comment: string | null
  /** When the officer confirmed the finished day; null while it is still a plan. */
  confirmedAt: IsoDateTime | null
}

/** Schema v8: an own exam question, the progress of a question, and an answer given (`domain/study.ts`). */
export interface StudyQuestionRow {
  id: string
  person_id: string
  category: string
  prompt: string
  answer: string
  wrong_json: string
  explanation: string | null
  reference: string | null
  created_at: string
  updated_at: string
}

export interface StudyProgressRow {
  id: string
  person_id: string
  question_id: string
  step: number
  due_day: string
  first_day: string
  last_day: string
  asked: number
  right_count: number
  hidden: number
  created_at: string
  updated_at: string
}

export interface StudyAnswerRow {
  id: string
  person_id: string
  question_id: string
  category: string
  day: string
  result: string
  created_at: string
  updated_at: string
}

export interface StudyExamRow {
  id: string
  person_id: string
  kind: string
  category: string | null
  seed: number
  pass_mark: number
  minutes: number
  day: string
  started_at: string
  finished_at: string | null
  items_json: string
  created_at: string
  updated_at: string
}

export interface ColregsAnswerRow {
  id: string
  person_id: string
  day: string
  topic: string
  item: string
  was_right: number
  created_at: string
  updated_at: string
}

export interface RestDayRow {
  id: string
  person_id: string
  assignment_id: string | null
  day: string
  offset_min: number
  work_json: string
  comment: string | null
  confirmed_at: string | null
  created_at: string
  updated_at: string
}
