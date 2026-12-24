/**
 * Zod schemas (docs/architecture.md §1: "Schemas in src/domain/schemas.ts; used for backup
 * import and forms").
 *
 * - `*InputSchema` / `*PatchSchema`: storage-level validation applied by the repositories.
 *   They are permissive about content (drafts may be half-typed) and strict about shape.
 * - `*FormSchema`: stricter rules for finished forms (required names, valid IMO/MMSI).
 * - `*RowSchema` / `rowSchemas`: rows exactly as stored, for backup `data.json` validation.
 */
import { z } from 'zod'
import {
  BACKUP_KINDS,
  CERTIFICATE_CATEGORIES,
  CERTIFICATE_WORKFLOWS,
  EMPLOYER_KINDS,
  ERROR_LEVELS,
  JOB_ORDER_PRIORITIES,
  JOB_ORDER_REMINDERS,
  JOB_ORDER_STATUSES,
  NAV_LOG_KINDS,
  ORIGINAL_LOCATIONS,
  WATCH_PATTERNS,
} from './types'
import { STUDY_CATEGORIES } from './study'
import { isValidYmd } from './ymd'

/** Human-readable zod issues: `path: message`. */
export function formatZodIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => `${issue.path.map(String).join('.') || '(root)'}: ${issue.message}`)
}

// ---------------------------------------------------------------------------
// primitives
// ---------------------------------------------------------------------------

export const ISO_DATETIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/

export const isoDateTimeSchema = z.string().regex(ISO_DATETIME_PATTERN, 'Expected an ISO 8601 date-time')
export const ymdSchema = z.string().refine((v) => isValidYmd(v), 'Expected a calendar date as YYYY-MM-DD')
export const idSchema = z.string().min(1).max(64)

const optionalText = (max: number) => z.string().max(max).nullable().optional()

/** IMO ship identification number: seven digits, the last being a weighted check digit. */
export function isValidImo(value: string): boolean {
  if (!/^\d{7}$/.test(value)) return false
  let sum = 0
  for (let i = 0; i < 6; i++) sum += Number(value.charAt(i)) * (7 - i)
  return sum % 10 === Number(value.charAt(6))
}

export const imoSchema = z
  .string()
  .regex(/^\d{7}$/, 'An IMO number has 7 digits')
  .refine(isValidImo, 'IMO check digit does not match')
export const mmsiSchema = z.string().regex(/^\d{9}$/, 'An MMSI has 9 digits')
export const callSignSchema = z.string().regex(/^[A-Za-z0-9]{2,8}$/, 'A call sign has 2 to 8 letters or digits')

/** Accepts a valid value, an empty string or null: form fields that may be left blank. */
const blankOr = <T extends z.ZodType>(schema: T) => z.union([schema, z.literal(''), z.null()]).optional()

// ---------------------------------------------------------------------------
// person
// ---------------------------------------------------------------------------

export const personInputSchema = z.object({
  fullName: z.string().max(200).optional(),
  rank: z.string().max(100).optional(),
})
export type PersonInput = z.infer<typeof personInputSchema>

// ---------------------------------------------------------------------------
// ship
// ---------------------------------------------------------------------------

export const shipInputSchema = z.object({
  name: z.string().max(200),
  imo: optionalText(20),
  callSign: optionalText(20),
  flag: optionalText(100),
  shipType: optionalText(100),
  mmsi: optionalText(20),
  /** Gross tonnage (schema v2). */
  grt: z.number().min(0).max(1_000_000).nullable().optional(),
  /** Main engine power in kW (schema v2). */
  kw: z.number().min(0).max(1_000_000).nullable().optional(),
})
export type ShipInput = z.infer<typeof shipInputSchema>
export const shipPatchSchema = shipInputSchema.partial()
export type ShipPatch = z.infer<typeof shipPatchSchema>

export const shipFormSchema = z.object({
  name: z.string().trim().min(1, 'Ship name is required').max(200),
  imo: blankOr(imoSchema),
  callSign: blankOr(callSignSchema),
  flag: optionalText(100),
  shipType: optionalText(100),
  mmsi: blankOr(mmsiSchema),
  grt: z.number().min(0).max(1_000_000).nullable().optional(),
  kw: z.number().min(0).max(1_000_000).nullable().optional(),
})

// ---------------------------------------------------------------------------
// ship_assignment
// ---------------------------------------------------------------------------

export const assignmentInputSchema = z.object({
  personId: idSchema,
  shipId: idSchema,
  rank: z.string().max(100).optional(),
  signOnDate: ymdSchema.nullable().optional(),
  contractMonths: z.number().int().min(0).max(60).nullable().optional(),
  plannedSignOffDate: ymdSchema.nullable().optional(),
  signOffDate: ymdSchema.nullable().optional(),
  isCurrent: z.boolean().optional(),
  notes: z.string().max(4000).nullable().optional(),
})
export type AssignmentInput = z.infer<typeof assignmentInputSchema>
export const assignmentPatchSchema = assignmentInputSchema.partial()
export type AssignmentPatch = z.infer<typeof assignmentPatchSchema>

// ---------------------------------------------------------------------------
// watch_schedule
// ---------------------------------------------------------------------------

export const watchPatternSchema = z.enum(WATCH_PATTERNS)

export const watchBlockSchema = z
  .object({
    startMin: z.number().int().min(0).max(1440),
    endMin: z.number().int().min(0).max(1440),
  })
  .refine((b) => b.endMin > b.startMin, { message: 'A watch block must end after it starts' })

export const watchBlocksSchema = z
  .array(watchBlockSchema)
  .max(8)
  .superRefine((blocks, ctx) => {
    const sorted = [...blocks].sort((a, b) => a.startMin - b.startMin)
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]
      const cur = sorted[i]
      if (prev && cur && cur.startMin < prev.endMin) {
        ctx.addIssue({ code: 'custom', message: 'Watch blocks must not overlap' })
        return
      }
    }
  })

export const watchScheduleInputSchema = z.object({
  assignmentId: idSchema,
  pattern: watchPatternSchema,
  blocks: watchBlocksSchema.optional(),
})
export type WatchScheduleInput = z.infer<typeof watchScheduleInputSchema>

// ---------------------------------------------------------------------------
// Phase 2 (schema v2): the Me section
// ---------------------------------------------------------------------------

const optionalYmd = ymdSchema.nullable().optional()
const optionalMeasure = (max: number) => z.number().min(0).max(max).nullable().optional()
/** Loose e-mail shape for finished forms (one "@", a dot in the domain, no spaces). */
export const emailSchema = z.string().trim().regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Expected an e-mail address').max(200)
/** Phone numbers as typed: digits, spaces and + ( ) - . / only. */
export const phoneSchema = z.string().trim().regex(/^[+()0-9 ./-]{3,40}$/, 'Expected a phone number')

/** Choices the profile form offers; stored as free text so nothing is lost on import. */
export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const

/** True when `a` and `b` are both set and `b` is before `a`. */
function reversed(a: string | null | undefined, b: string | null | undefined): boolean {
  return typeof a === 'string' && typeof b === 'string' && a !== '' && b !== '' && b < a
}

// person_profile -------------------------------------------------------------

export const personProfilePatchSchema = z.object({
  dateOfBirth: optionalYmd,
  placeOfBirth: optionalText(200),
  nationality: optionalText(100),
  sex: optionalText(50),
  heightCm: optionalMeasure(300),
  weightKg: optionalMeasure(500),
  bloodType: optionalText(10),
  photoAttachmentId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/).nullable().optional(),
  address: optionalText(1000),
  mobile: optionalText(50),
  email: optionalText(200),
  crewId: optionalText(100),
  coverallSize: optionalText(20),
  boilersuitSize: optionalText(20),
  shoeSize: optionalText(20),
})
export type PersonProfilePatch = z.infer<typeof personProfilePatchSchema>

export const personProfileFormSchema = personProfilePatchSchema.extend({
  email: blankOr(emailSchema),
  mobile: blankOr(phoneSchema),
  bloodType: blankOr(z.enum(BLOOD_TYPES)),
})

// next_of_kin ----------------------------------------------------------------

export const nextOfKinInputSchema = z.object({
  personId: idSchema,
  name: z.string().max(200).optional(),
  relationship: optionalText(100),
  address: optionalText(1000),
  phone: optionalText(50),
  phoneAlt: optionalText(50),
  email: optionalText(200),
  isPrimary: z.boolean().optional(),
  notes: optionalText(4000),
})
export type NextOfKinInput = z.infer<typeof nextOfKinInputSchema>
export const nextOfKinPatchSchema = nextOfKinInputSchema.omit({ personId: true }).partial()
export type NextOfKinPatch = z.infer<typeof nextOfKinPatchSchema>

export const nextOfKinFormSchema = nextOfKinPatchSchema.extend({
  name: z.string().trim().min(1, 'Name is required').max(200),
  phone: blankOr(phoneSchema),
  phoneAlt: blankOr(phoneSchema),
  email: blankOr(emailSchema),
})

// employer -------------------------------------------------------------------

export const employerKindSchema = z.enum(EMPLOYER_KINDS)

export const employerInputSchema = z.object({
  personId: idSchema,
  kind: employerKindSchema,
  name: z.string().max(200).optional(),
  address: optionalText(1000),
  contactPerson: optionalText(200),
  phone: optionalText(50),
  email: optionalText(200),
  notes: optionalText(4000),
})
export type EmployerInput = z.infer<typeof employerInputSchema>
export const employerPatchSchema = employerInputSchema.omit({ personId: true }).partial()
export type EmployerPatch = z.infer<typeof employerPatchSchema>

export const employerFormSchema = employerPatchSchema.extend({
  name: z.string().trim().min(1, 'Name is required').max(200),
  phone: blankOr(phoneSchema),
  email: blankOr(emailSchema),
})

// bank_account ---------------------------------------------------------------

export const bankAccountInputSchema = z.object({
  personId: idSchema,
  bankName: z.string().max(200).optional(),
  accountName: optionalText(200),
  accountNumber: optionalText(64),
  branch: optionalText(200),
  swift: optionalText(20),
  allotmentNotes: optionalText(4000),
  isPrimary: z.boolean().optional(),
})
export type BankAccountInput = z.infer<typeof bankAccountInputSchema>
export const bankAccountPatchSchema = bankAccountInputSchema.omit({ personId: true }).partial()
export type BankAccountPatch = z.infer<typeof bankAccountPatchSchema>

/** SWIFT/BIC: 4 bank letters, 2 country letters, 2 location characters, optional 3 branch characters. */
export const swiftSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{6}[A-Za-z0-9]{2}([A-Za-z0-9]{3})?$/, 'A SWIFT/BIC code has 8 or 11 letters or digits')

export const bankAccountFormSchema = bankAccountPatchSchema.extend({
  bankName: z.string().trim().min(1, 'Bank name is required').max(200),
  accountNumber: blankOr(z.string().trim().regex(/^[A-Za-z0-9 -]{1,64}$/, 'Letters, digits, spaces and "-" only')),
  swift: blankOr(swiftSchema),
})

// certificate ----------------------------------------------------------------

export const certificateCategorySchema = z.enum(CERTIFICATE_CATEGORIES)
export const certificateWorkflowSchema = z.enum(CERTIFICATE_WORKFLOWS)
export const originalLocationSchema = z.enum(ORIGINAL_LOCATIONS)
/** Preset keys are lower_snake identifiers (`domain/certificatePresets.ts`). */
export const certificateTypeKeySchema = z.string().regex(/^[a-z][a-z0-9_]{0,63}$/, 'Expected a preset key')

export const certificateInputSchema = z.object({
  personId: idSchema,
  typeKey: certificateTypeKeySchema.nullable().optional(),
  customType: optionalText(200),
  category: certificateCategorySchema.optional(),
  number: z.string().max(100).optional(),
  title: optionalText(300),
  issuingAuthority: optionalText(200),
  placeOfIssue: optionalText(200),
  trainingCentre: optionalText(200),
  courseStartDate: optionalYmd,
  courseEndDate: optionalYmd,
  issueDate: optionalYmd,
  expiryDate: optionalYmd,
  noExpiry: z.boolean().optional(),
  revalidationDate: optionalYmd,
  grade: optionalText(300),
  workflow: certificateWorkflowSchema.optional(),
  originalLocation: originalLocationSchema.optional(),
  originalLocationNote: optionalText(200),
  supersededById: idSchema.nullable().optional(),
  notes: optionalText(4000),
})
export type CertificateInput = z.infer<typeof certificateInputSchema>
export const certificatePatchSchema = certificateInputSchema.omit({ personId: true }).partial()
export type CertificatePatch = z.infer<typeof certificatePatchSchema>

/**
 * A finished certificate form: a type (preset or custom label), a number, an issue date, and an
 * expiry date unless "No expiry"; dates in order.
 */
export const certificateFormSchema = certificatePatchSchema
  .extend({
    number: z.string().trim().min(1, 'Document number is required').max(100),
    issueDate: ymdSchema,
  })
  .superRefine((v, ctx) => {
    const hasPreset = typeof v.typeKey === 'string' && v.typeKey !== ''
    const hasCustom = typeof v.customType === 'string' && v.customType.trim() !== ''
    if (!hasPreset && !hasCustom) ctx.addIssue({ code: 'custom', path: ['typeKey'], message: 'Choose a document type or enter one' })
    if (!v.noExpiry && !v.expiryDate) ctx.addIssue({ code: 'custom', path: ['expiryDate'], message: 'Expiry date is required (or tick "No expiry")' })
    if (!v.noExpiry && reversed(v.issueDate, v.expiryDate)) {
      ctx.addIssue({ code: 'custom', path: ['expiryDate'], message: 'Expiry date is before the issue date' })
    }
    if (reversed(v.courseStartDate, v.courseEndDate)) {
      ctx.addIssue({ code: 'custom', path: ['courseEndDate'], message: 'Course end is before course start' })
    }
  })

// sea_service_entry ----------------------------------------------------------

export const seaServiceEntryInputSchema = z.object({
  personId: idSchema,
  vesselName: z.string().max(200).optional(),
  vesselType: optionalText(100),
  flag: optionalText(100),
  company: optionalText(200),
  grt: optionalMeasure(1_000_000),
  kw: optionalMeasure(1_000_000),
  rank: z.string().max(100).optional(),
  signOnDate: optionalYmd,
  signOffDate: optionalYmd,
  notes: optionalText(4000),
})
export type SeaServiceEntryInput = z.infer<typeof seaServiceEntryInputSchema>
export const seaServiceEntryPatchSchema = seaServiceEntryInputSchema.omit({ personId: true }).partial()
export type SeaServiceEntryPatch = z.infer<typeof seaServiceEntryPatchSchema>

export const seaServiceEntryFormSchema = seaServiceEntryPatchSchema
  .extend({
    vesselName: z.string().trim().min(1, 'Vessel name is required').max(200),
    rank: z.string().trim().min(1, 'Rank is required').max(100),
    signOnDate: ymdSchema,
    signOffDate: ymdSchema,
  })
  .refine((v) => !reversed(v.signOnDate, v.signOffDate), { path: ['signOffDate'], message: 'Sign-off is before sign-on' })

/**
 * The sea-service form as of ship's `today`: also rejects a sign-off after today (past service
 * only; a running contract lives on the Ship tab). Sign-on after sign-off stays an error.
 */
export function seaServiceEntryFormSchemaAt(today: string) {
  return seaServiceEntryFormSchema.refine((v) => !reversed(v.signOffDate, today), { path: ['signOffDate'], message: 'Sign-off is after today' })
}

// home_leave_plan ------------------------------------------------------------

export const homeLeavePlanInputSchema = z.object({
  personId: idSchema,
  assignmentId: idSchema.nullable().optional(),
  leaveStartDate: optionalYmd,
  plannedLeaveDays: z.number().int().min(0).max(3650).nullable().optional(),
  leaveEndDate: optionalYmd,
  targetJoiningDate: optionalYmd,
  notes: optionalText(4000),
})
export type HomeLeavePlanInput = z.infer<typeof homeLeavePlanInputSchema>
export const homeLeavePlanPatchSchema = homeLeavePlanInputSchema.omit({ personId: true }).partial()
export type HomeLeavePlanPatch = z.infer<typeof homeLeavePlanPatchSchema>

export const homeLeavePlanFormSchema = homeLeavePlanPatchSchema
  .refine((v) => !reversed(v.leaveStartDate, v.leaveEndDate), { path: ['leaveEndDate'], message: 'Leave ends before it starts' })
  .refine((v) => !reversed(v.leaveStartDate, v.targetJoiningDate), { path: ['targetJoiningDate'], message: 'Joining date is before the leave starts' })

// ---------------------------------------------------------------------------
// job_order (schema v5): the duty calendar
// ---------------------------------------------------------------------------

export const jobOrderStatusSchema = z.enum(JOB_ORDER_STATUSES)
export const jobOrderReminderSchema = z.enum(JOB_ORDER_REMINDERS)
export const jobOrderPrioritySchema = z.enum(JOB_ORDER_PRIORITIES)

/** Ship's clock offset from UTC in minutes (the same ±14 h Settings > Time accepts). */
export const zoneOffsetMinutesSchema = z.number().int().min(-14 * 60).max(14 * 60)

/** A stored ship moment: the UTC instant, the offset it was entered at, and whether it has a time. */
export const shipMomentSchema = z.object({
  at: isoDateTimeSchema,
  offsetMinutes: zoneOffsetMinutesSchema,
  hasTime: z.boolean(),
})

/**
 * A ship moment as typed (Postel's law): a date in any form the date parser reads ("2026-12-14",
 * "14/12/2026", "14 Dec 2026", "20261214"), an optional time ("14:30", "1430", "14.30", "2:30 pm";
 * blank for the whole day) and the ship's offset. The repository turns it into a `ShipMoment`.
 */
export const shipLocalMomentSchema = z.object({
  date: z.string().trim().min(1).max(40),
  time: z.string().trim().max(20).nullable().optional(),
  offsetMinutes: zoneOffsetMinutesSchema,
})

export const jobOrderMomentInputSchema = z.union([shipMomentSchema, shipLocalMomentSchema])
export type JobOrderMomentInput = z.infer<typeof jobOrderMomentInputSchema>

export const jobOrderInputSchema = z.object({
  personId: idSchema,
  assignmentId: idSchema.nullable().optional(),
  title: z.string().trim().max(200),
  details: optionalText(4000),
  givenBy: z.string().trim().max(100).nullable().optional(),
  start: jobOrderMomentInputSchema.nullable().optional(),
  due: jobOrderMomentInputSchema,
  status: jobOrderStatusSchema.optional(),
  doneAt: isoDateTimeSchema.nullable().optional(),
  notes: optionalText(4000),
  reminder: jobOrderReminderSchema.optional(),
  priority: jobOrderPrioritySchema.optional(),
})
export type JobOrderInput = z.infer<typeof jobOrderInputSchema>
export const jobOrderPatchSchema = jobOrderInputSchema.omit({ personId: true }).partial()
export type JobOrderPatch = z.infer<typeof jobOrderPatchSchema>

/** The finished create form: a title is required. */
export const jobOrderFormSchema = z.object({
  title: z.string().trim().min(1, 'A job order needs a title').max(200),
})

// ---------------------------------------------------------------------------
// nav_log (schema v6): the navigation log
// ---------------------------------------------------------------------------

export const navLogKindSchema = z.enum(NAV_LOG_KINDS)

export const navLogStepSchema = z.object({
  key: z.string().min(1).max(64),
  label: z.string().max(400),
  value: z.string().max(400),
  num: z.number().finite().optional(),
  unit: z.string().max(16).optional(),
  /** The working section it belongs to ('corrections', 'almanac', ...), for display. */
  group: z.string().max(32).optional(),
})

export const navLogValueSchema = z.union([z.number().finite(), z.string().max(400), z.boolean(), z.null()])

/** A result to save: what the tool computed, with its working. */
export const navLogInputSchema = z.object({
  personId: idSchema.nullable().optional(),
  assignmentId: idSchema.nullable().optional(),
  kind: navLogKindSchema,
  observedAt: isoDateTimeSchema,
  lat: z.number().min(-90).max(90).nullable().optional(),
  lon: z.number().min(-180).max(180).nullable().optional(),
  body: z.string().trim().min(1).max(64).nullable().optional(),
  inputs: z.record(z.string().max(64), z.unknown()).optional(),
  results: z.record(z.string().max(64), navLogValueSchema).optional(),
  steps: z.array(navLogStepSchema).max(500).optional(),
  warnings: z.array(z.string().max(1000)).max(50).optional(),
  notes: optionalText(4000),
})
export type NavLogInput = z.infer<typeof navLogInputSchema>

// ---------------------------------------------------------------------------
// rest_day (schema v7): the hours of rest record
// ---------------------------------------------------------------------------

/** Work in minutes from 00:00; a day on which the clocks go back is longer than 24 h. */
export const restWorkSchema = z
  .array(
    z
      .object({ startMin: z.number().int().min(0).max(1620), endMin: z.number().int().min(0).max(1620) })
      .refine((b) => b.endMin > b.startMin, { message: 'Work must end after it starts' }),
  )
  .max(60)

export const restDayInputSchema = z.object({
  id: idSchema.optional(),
  personId: idSchema,
  assignmentId: idSchema.nullable().optional(),
  day: ymdSchema,
  offsetMinutes: z.number().int().min(-840).max(840),
  work: restWorkSchema,
  comment: optionalText(500),
})
export type RestDayInput = z.infer<typeof restDayInputSchema>
export const restDayPatchSchema = restDayInputSchema.pick({ comment: true }).extend({ offsetMinutes: z.number().int().min(-840).max(840).optional() })

// ---------------------------------------------------------------------------
// exam study
// ---------------------------------------------------------------------------

export const STUDY_TEXT_MAX = { prompt: 400, choice: 200, explanation: 1000, reference: 120 } as const
const studyChoice = z.string().trim().min(1).max(STUDY_TEXT_MAX.choice)
/** The wrong choices of an own question: none for a card, at most three. */
export const studyWrongSchema = z.array(studyChoice).max(3)
export const ownQuestionInputSchema = z
  .object({
    id: idSchema.optional(),
    category: z.enum(STUDY_CATEGORIES),
    prompt: z.string().trim().min(1).max(STUDY_TEXT_MAX.prompt),
    answer: studyChoice,
    wrong: studyWrongSchema,
    explanation: z.string().trim().max(STUDY_TEXT_MAX.explanation).nullable().optional(),
    reference: z.string().trim().max(STUDY_TEXT_MAX.reference).nullable().optional(),
  })
  .refine((q) => new Set([q.answer, ...q.wrong].map((c) => c.toLowerCase())).size === q.wrong.length + 1, { path: ['wrong'], message: 'choices must differ' })
export type OwnQuestionInput = z.input<typeof ownQuestionInputSchema>

/** The questions of a mock exam, as stored in `items_json`. */
export const examItemsSchema = z
  .array(z.object({ questionId: idSchema, category: z.enum(STUDY_CATEGORIES), picked: z.string().nullable(), marked: z.boolean(), right: z.boolean().nullable() }))
  .max(200)

// ---------------------------------------------------------------------------
// rows as stored (backup data.json)
// ---------------------------------------------------------------------------

const timestampsRow = { created_at: z.string(), updated_at: z.string() }
const flag01 = z.number().int().min(0).max(1)

export const personRowSchema = z.object({ id: idSchema, full_name: z.string(), rank: z.string(), ...timestampsRow })
export const shipRowSchema = z.object({
  id: idSchema,
  name: z.string(),
  imo: z.string().nullable(),
  call_sign: z.string().nullable(),
  flag: z.string().nullable(),
  ship_type: z.string().nullable(),
  mmsi: z.string().nullable(),
  /** Schema v2; absent in v1 backups. */
  grt: z.number().nullable().optional(),
  kw: z.number().nullable().optional(),
  ...timestampsRow,
})
export const shipAssignmentRowSchema = z.object({
  id: idSchema,
  person_id: idSchema,
  ship_id: idSchema,
  rank: z.string(),
  sign_on_date: z.string().nullable(),
  contract_months: z.number().int().nullable(),
  planned_sign_off_date: z.string().nullable(),
  sign_off_date: z.string().nullable(),
  is_current: flag01,
  notes: z.string().nullable(),
  ...timestampsRow,
})
export const watchScheduleRowSchema = z.object({
  id: idSchema,
  assignment_id: idSchema,
  pattern: z.string(),
  blocks_json: z.string(),
  ...timestampsRow,
})
export const appSettingRowSchema = z.object({ key: z.string().min(1), value_json: z.string(), updated_at: z.string() })
export const errorLogRowSchema = z.object({
  id: z.number().int(),
  at: z.string(),
  level: z.enum(ERROR_LEVELS),
  source: z.string().nullable(),
  message: z.string(),
  stack: z.string().nullable(),
  context_json: z.string().nullable(),
})
export const backupLogRowSchema = z.object({
  id: idSchema,
  at: z.string(),
  kind: z.enum(BACKUP_KINDS),
  file_name: z.string().nullable(),
  size_bytes: z.number().int().nullable(),
  encrypted: flag01,
  ok: flag01,
  message: z.string().nullable(),
})
/** Attachment ids name the stored file (`attachments/<id>`): no dots, slashes or other path syntax. */
export const safeFileIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, 'Expected 1–64 letters, digits, "-" or "_"')

export const attachmentRowSchema = z.object({
  id: safeFileIdSchema,
  owner_table: z.string().min(1),
  owner_id: idSchema,
  kind: z.string(),
  file_name: z.string(),
  mime: z.string(),
  size_bytes: z.number().int().nullable(),
  sha256: z.string().nullable(),
  created_at: z.string(),
})

const textOrNull = z.string().nullable()
const numOrNull = z.number().nullable()

export const personProfileRowSchema = z.object({
  id: idSchema,
  person_id: idSchema,
  date_of_birth: textOrNull,
  place_of_birth: textOrNull,
  nationality: textOrNull,
  sex: textOrNull,
  height_cm: numOrNull,
  weight_kg: numOrNull,
  blood_type: textOrNull,
  photo_attachment_id: textOrNull,
  address: textOrNull,
  mobile: textOrNull,
  email: textOrNull,
  crew_id: textOrNull,
  coverall_size: textOrNull,
  boilersuit_size: textOrNull,
  shoe_size: textOrNull,
  ...timestampsRow,
})
export const nextOfKinRowSchema = z.object({
  id: idSchema,
  person_id: idSchema,
  name: z.string(),
  relationship: textOrNull,
  address: textOrNull,
  phone: textOrNull,
  phone_alt: textOrNull,
  email: textOrNull,
  is_primary: flag01,
  notes: textOrNull,
  ...timestampsRow,
})
export const employerRowSchema = z.object({
  id: idSchema,
  person_id: idSchema,
  kind: z.enum(EMPLOYER_KINDS),
  name: z.string(),
  address: textOrNull,
  contact_person: textOrNull,
  phone: textOrNull,
  email: textOrNull,
  notes: textOrNull,
  ...timestampsRow,
})
export const bankAccountRowSchema = z.object({
  id: idSchema,
  person_id: idSchema,
  bank_name: z.string(),
  account_name: textOrNull,
  account_number: textOrNull,
  branch: textOrNull,
  swift: textOrNull,
  allotment_notes: textOrNull,
  is_primary: flag01,
  ...timestampsRow,
})
export const certificateRowSchema = z.object({
  id: idSchema,
  person_id: idSchema,
  type_key: textOrNull,
  custom_type: textOrNull,
  category: z.enum(CERTIFICATE_CATEGORIES),
  number: z.string(),
  title: textOrNull,
  issuing_authority: textOrNull,
  place_of_issue: textOrNull,
  training_centre: textOrNull,
  course_start_date: textOrNull,
  course_end_date: textOrNull,
  issue_date: textOrNull,
  expiry_date: textOrNull,
  no_expiry: flag01,
  revalidation_date: textOrNull,
  grade: textOrNull,
  workflow: z.enum(CERTIFICATE_WORKFLOWS),
  original_location: z.enum(ORIGINAL_LOCATIONS),
  original_location_note: textOrNull,
  superseded_by_id: textOrNull,
  notes: textOrNull,
  ...timestampsRow,
})
export const seaServiceEntryRowSchema = z.object({
  id: idSchema,
  person_id: idSchema,
  vessel_name: z.string(),
  vessel_type: textOrNull,
  flag: textOrNull,
  company: textOrNull,
  grt: numOrNull,
  kw: numOrNull,
  rank: z.string(),
  sign_on_date: textOrNull,
  sign_off_date: textOrNull,
  notes: textOrNull,
  ...timestampsRow,
})
export const jobOrderRowSchema = z.object({
  id: idSchema,
  person_id: idSchema,
  assignment_id: textOrNull,
  title: z.string(),
  details: textOrNull,
  given_by: textOrNull,
  start_at: textOrNull,
  start_offset_min: z.number().int().nullable(),
  start_has_time: flag01,
  due_at: z.string(),
  due_offset_min: z.number().int(),
  due_has_time: flag01,
  status: z.string(),
  done_at: textOrNull,
  notes: textOrNull,
  reminder: z.string(),
  priority: z.string(),
  ...timestampsRow,
})
export const navLogRowSchema = z.object({
  id: idSchema,
  person_id: textOrNull,
  assignment_id: textOrNull,
  kind: z.string(),
  observed_at: z.string(),
  lat: numOrNull,
  lon: numOrNull,
  body: textOrNull,
  inputs_json: z.string(),
  results_json: z.string(),
  steps_json: z.string(),
  warnings_json: z.string(),
  notes: textOrNull,
  ...timestampsRow,
})
export const restDayRowSchema = z.object({
  id: idSchema,
  person_id: idSchema,
  assignment_id: textOrNull,
  day: z.string(),
  offset_min: z.number().int(),
  work_json: z.string(),
  comment: textOrNull,
  confirmed_at: textOrNull,
  ...timestampsRow,
})
export const studyQuestionRowSchema = z.object({
  id: idSchema,
  person_id: idSchema,
  category: z.string(),
  prompt: z.string(),
  answer: z.string(),
  wrong_json: z.string(),
  explanation: textOrNull,
  reference: textOrNull,
  ...timestampsRow,
})
export const studyProgressRowSchema = z.object({
  id: idSchema,
  person_id: idSchema,
  question_id: idSchema,
  step: z.number().int(),
  due_day: z.string(),
  first_day: z.string(),
  last_day: z.string(),
  asked: z.number().int(),
  right_count: z.number().int(),
  hidden: flag01,
  ...timestampsRow,
})
export const studyAnswerRowSchema = z.object({ id: idSchema, person_id: idSchema, question_id: idSchema, category: z.string(), day: z.string(), result: z.string(), ...timestampsRow })
export const studyExamRowSchema = z.object({
  id: idSchema,
  person_id: idSchema,
  kind: z.string(),
  category: textOrNull,
  seed: z.number().int(),
  pass_mark: z.number().int(),
  minutes: z.number().int(),
  day: z.string(),
  started_at: z.string(),
  finished_at: textOrNull,
  items_json: z.string(),
  ...timestampsRow,
})
export const colregsAnswerRowSchema = z.object({ id: idSchema, person_id: idSchema, day: z.string(), topic: z.string(), item: z.string(), was_right: z.number().int(), ...timestampsRow })
export const homeLeavePlanRowSchema = z.object({
  id: idSchema,
  person_id: idSchema,
  assignment_id: textOrNull,
  leave_start_date: textOrNull,
  planned_leave_days: z.number().int().nullable(),
  leave_end_date: textOrNull,
  target_joining_date: textOrNull,
  notes: textOrNull,
  ...timestampsRow,
})

/** Row schemas by table name, in foreign-key insertion order (parents before children). */
export const rowSchemas = {
  person: personRowSchema,
  ship: shipRowSchema,
  ship_assignment: shipAssignmentRowSchema,
  watch_schedule: watchScheduleRowSchema,
  app_setting: appSettingRowSchema,
  attachment: attachmentRowSchema,
  person_profile: personProfileRowSchema,
  next_of_kin: nextOfKinRowSchema,
  employer: employerRowSchema,
  bank_account: bankAccountRowSchema,
  certificate: certificateRowSchema,
  sea_service_entry: seaServiceEntryRowSchema,
  home_leave_plan: homeLeavePlanRowSchema,
  job_order: jobOrderRowSchema,
  nav_log: navLogRowSchema,
  rest_day: restDayRowSchema,
  study_question: studyQuestionRowSchema,
  study_progress: studyProgressRowSchema,
  study_answer: studyAnswerRowSchema,
  study_exam: studyExamRowSchema,
  colregs_answer: colregsAnswerRowSchema,
  error_log: errorLogRowSchema,
  backup_log: backupLogRowSchema,
} as const
export type RowSchemaTable = keyof typeof rowSchemas
