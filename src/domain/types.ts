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

export const THEMES = ['day', 'dark', 'night', 'auto'] as const
export type Theme = (typeof THEMES)[number]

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
// Phase 3 (schema v3): the ship's LSA/FFA register, checklists, defects, ship certificates.
// Every table carries `ship_id` (ON DELETE CASCADE): ship records belong to the ship, never to the person.
// ---------------------------------------------------------------------------

/** Life-saving appliances or fire-fighting appliances. */
export const LSA_CATEGORIES = ['lsa', 'ffa'] as const
export type LsaCategory = (typeof LSA_CATEGORIES)[number]

/** A stored flag shown beside the computed status (neutral). */
export const LSA_STATUS_OVERRIDES = ['none', 'out_of_service', 'landed_for_service'] as const
export type LsaStatusOverride = (typeof LSA_STATUS_OVERRIDES)[number]

/**
 * What a tracked date is about. Stable keys (stored in `lsa_due.kind`).
 * `expiry`, `hru_expiry` and `battery_expiry` read "Expired" once past; the others read "Overdue".
 */
export const LSA_DUE_KINDS = [
  'service',
  'annual_inspection',
  'annual_test',
  'shore_maintenance',
  'hru_expiry',
  'battery_expiry',
  'expiry',
  'hydrostatic_test',
  'end_for_end',
  'renewal',
  'release_gear_test',
  'custom',
] as const
export type LsaDueKind = (typeof LSA_DUE_KINDS)[number]

/** `interval`: last done + interval months → next due. `expiry`: a fixed date. */
export const LSA_DUE_MODES = ['interval', 'expiry'] as const
export type LsaDueMode = (typeof LSA_DUE_MODES)[number]

export interface LsaItem extends Timestamps {
  id: string
  shipId: string
  category: LsaCategory
  /** Preset key from `domain/shipPresets.ts`, or null for a custom type. */
  typeKey: string | null
  /** Label of a custom type (used when `typeKey` is null). */
  customType: string | null
  /** Free text, e.g. "Boat deck, port". One item per location for counted types. */
  location: string
  quantity: number
  serialNumber: string | null
  makeModel: string | null
  manufactureDate: Ymd | null
  statusOverride: LsaStatusOverride
  notes: string | null
}

export interface LsaItemRow {
  id: string
  ship_id: string
  category: string
  type_key: string | null
  custom_type: string | null
  location: string
  quantity: number
  serial_number: string | null
  make_model: string | null
  manufacture_date: string | null
  status_override: string
  notes: string | null
  created_at: string
  updated_at: string
}

/** One tracked date of an item ("due item"). */
export interface LsaDue extends Timestamps {
  id: string
  shipId: string
  itemId: string
  kind: LsaDueKind
  /** Label when `kind` is 'custom' (or to rename a preset due). */
  customLabel: string | null
  mode: LsaDueMode
  /** Interval mode: months between services/tests. */
  intervalMonths: number | null
  /** Interval mode: when it was last done. */
  lastDoneDate: Ymd | null
  /** Expiry mode: the fixed date. */
  expiryDate: Ymd | null
  /** Set by hand: wins over the computed next due date until the next "Mark done". */
  overrideNextDue: Ymd | null
  /** Order within the item (preset order first). */
  position: number
  notes: string | null
}

export interface LsaDueRow {
  id: string
  ship_id: string
  item_id: string
  kind: string
  custom_label: string | null
  mode: string
  interval_months: number | null
  last_done_date: string | null
  expiry_date: string | null
  override_next_due: string | null
  position: number
  notes: string | null
  created_at: string
  updated_at: string
}

/** One "Mark done" event: kept so the history survives when last-done moves forward. */
export interface LsaServiceLog {
  id: string
  shipId: string
  itemId: string
  dueId: string
  /** Due kind at the time (the due row may be edited later). */
  kind: LsaDueKind
  doneDate: Ymd
  doneBy: string | null
  note: string | null
  /** The next due date that this event cleared (null if none was known). */
  dueDateBefore: Ymd | null
  /** The next due date after the event. */
  nextDueAfter: Ymd | null
  createdAt: IsoDateTime
}

export interface LsaServiceLogRow {
  id: string
  ship_id: string
  item_id: string
  due_id: string
  kind: string
  done_date: string
  done_by: string | null
  note: string | null
  due_date_before: string | null
  next_due_after: string | null
  created_at: string
}

export const CHECKLIST_FREQUENCIES = ['weekly', 'monthly'] as const
export type ChecklistFrequency = (typeof CHECKLIST_FREQUENCIES)[number]

export const CHECKLIST_RESULTS = ['ok', 'defect', 'na'] as const
export type ChecklistResult = (typeof CHECKLIST_RESULTS)[number]

export interface ChecklistTemplate extends Timestamps {
  id: string
  shipId: string
  kind: LsaCategory
  frequency: ChecklistFrequency
  title: string
  /** Key of the default template it was created from (`lsa_weekly`, …), or null for the user's own. */
  presetKey: string | null
  position: number
}

export interface ChecklistTemplateRow {
  id: string
  ship_id: string
  kind: string
  frequency: string
  title: string
  preset_key: string | null
  position: number
  created_at: string
  updated_at: string
}

export interface ChecklistTemplateItem extends Timestamps {
  id: string
  shipId: string
  templateId: string
  position: number
  /** Optional section heading the line sits under (long checklists are split into sections). */
  section: string | null
  text: string
  /** Optional equipment type (an LSA/FFA preset key) a defect on this line is usually about. */
  linkedTypeKey: string | null
}

export interface ChecklistTemplateItemRow {
  id: string
  ship_id: string
  template_id: string
  position: number
  section: string | null
  text: string
  linked_type_key: string | null
  created_at: string
  updated_at: string
}

export interface ChecklistRecord extends Timestamps {
  id: string
  shipId: string
  /** Null once the template is deleted (the record keeps its snapshot). */
  templateId: string | null
  /** Snapshot of the template at the time. */
  templateTitle: string
  kind: LsaCategory
  frequency: ChecklistFrequency
  /** Ship's date. */
  performedDate: Ymd
  /** Ship's time `HH:mm`, or null. */
  performedTime: string | null
  /** Ship's clock offset from UTC (minutes) when the record was made. */
  zoneOffsetMinutes: number
  /** Who did it (name as typed). */
  performedBy: string
  notes: string | null
}

export interface ChecklistRecordRow {
  id: string
  ship_id: string
  template_id: string | null
  template_title: string
  kind: string
  frequency: string
  performed_date: string
  performed_time: string | null
  zone_offset_minutes: number
  performed_by: string
  notes: string | null
  created_at: string
  updated_at: string
}

export interface ChecklistRecordItem extends Timestamps {
  id: string
  shipId: string
  recordId: string
  templateItemId: string | null
  position: number
  /** Snapshot of the line's section heading. */
  section: string | null
  /** Snapshot of the line's text. */
  text: string
  result: ChecklistResult
  note: string | null
}

export interface ChecklistRecordItemRow {
  id: string
  ship_id: string
  record_id: string
  template_item_id: string | null
  position: number
  section: string | null
  text: string
  result: string
  note: string | null
  created_at: string
  updated_at: string
}

export interface Defect extends Timestamps {
  id: string
  shipId: string
  lsaItemId: string | null
  checklistRecordItemId: string | null
  openedDate: Ymd
  description: string
  /** Null while open. */
  closedDate: Ymd | null
  closingNote: string | null
}

export interface DefectRow {
  id: string
  ship_id: string
  lsa_item_id: string | null
  checklist_record_item_id: string | null
  opened_date: string
  description: string
  closed_date: string | null
  closing_note: string | null
  created_at: string
  updated_at: string
}

export const SURVEY_MODES = ['none', 'annual', 'annual_intermediate'] as const
export type SurveyMode = (typeof SURVEY_MODES)[number]

/** Per-window override (index 1 = the first anniversary). Every field optional. */
export interface SurveyWindowOverride {
  /** Replaces the computed anniversary (the window centre). */
  anniversary?: Ymd
  opens?: Ymd
  closes?: Ymd
  /** The survey was done (endorsed) on this date: the window reads "Done". */
  doneDate?: Ymd
}

/** Keyed by window index as a string ("1" … "n"). */
export type SurveyWindowOverrides = Record<string, SurveyWindowOverride>

export interface ShipCertificate extends Timestamps {
  id: string
  shipId: string
  /** Preset key (`domain/shipPresets.ts` SHIP_CERTIFICATE_PRESETS) or null for a custom name. */
  typeKey: string | null
  customName: string | null
  number: string
  issuingAuthority: string | null
  issueDate: Ymd | null
  expiryDate: Ymd | null
  noExpiry: boolean
  surveyMode: SurveyMode
  /** With 'annual_intermediate': which annual window is the intermediate (2 or 3). */
  intermediateYear: 2 | 3 | null
  windowOverrides: SurveyWindowOverrides
  notes: string | null
}

export interface ShipCertificateRow {
  id: string
  ship_id: string
  type_key: string | null
  custom_name: string | null
  number: string
  issuing_authority: string | null
  issue_date: string | null
  expiry_date: string | null
  no_expiry: number
  survey_mode: string
  intermediate_year: number | null
  window_overrides_json: string
  notes: string | null
  created_at: string
  updated_at: string
}

/** Attachment kinds of ship records (`attachment.owner_table` in parentheses). */
export const SHIP_ATTACHMENT_OWNERS = ['lsa_item', 'checklist_record_item', 'defect', 'ship_certificate'] as const
export type ShipAttachmentOwner = (typeof SHIP_ATTACHMENT_OWNERS)[number]
/** `photo` for equipment, checklist lines and defects; `front`/`back`/`pdf` for ship certificates. */
export const SHIP_ATTACHMENT_KINDS = ['photo', 'front', 'back', 'pdf'] as const
export type ShipAttachmentKind = (typeof SHIP_ATTACHMENT_KINDS)[number]
