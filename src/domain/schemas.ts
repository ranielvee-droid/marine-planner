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
  CHECKLIST_FREQUENCIES,
  CHECKLIST_RESULTS,
  EMPLOYER_KINDS,
  ERROR_LEVELS,
  LSA_CATEGORIES,
  LSA_DUE_KINDS,
  LSA_DUE_MODES,
  LSA_STATUS_OVERRIDES,
  ORIGINAL_LOCATIONS,
  SURVEY_MODES,
  WATCH_PATTERNS,
} from './types'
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
// Phase 3 (schema v3): the ship's register
// ---------------------------------------------------------------------------

export const lsaCategorySchema = z.enum(LSA_CATEGORIES)
export const lsaStatusOverrideSchema = z.enum(LSA_STATUS_OVERRIDES)
export const lsaDueKindSchema = z.enum(LSA_DUE_KINDS)
export const lsaDueModeSchema = z.enum(LSA_DUE_MODES)
export const checklistFrequencySchema = z.enum(CHECKLIST_FREQUENCIES)
export const checklistResultSchema = z.enum(CHECKLIST_RESULTS)
export const surveyModeSchema = z.enum(SURVEY_MODES)
/** Preset keys are lower_snake identifiers (`domain/shipPresets.ts`). */
export const presetKeySchema = z.string().regex(/^[a-z][a-z0-9_]{0,63}$/, 'Expected a preset key')
/** Ship's clock time `HH:mm` (24 h). */
export const hhmmSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected a time as HH:mm')

// lsa_due ------------------------------------------------------------------

const lsaDueFields = {
  kind: lsaDueKindSchema,
  customLabel: optionalText(100),
  mode: lsaDueModeSchema.optional(),
  intervalMonths: z.number().int().min(1).max(240).nullable().optional(),
  lastDoneDate: optionalYmd,
  expiryDate: optionalYmd,
  overrideNextDue: optionalYmd,
  notes: optionalText(2000),
}

/** A due given while creating an item (no ids yet). */
export const lsaDueDraftSchema = z.object(lsaDueFields)
export type LsaDueDraft = z.infer<typeof lsaDueDraftSchema>

export const lsaDueInputSchema = z.object({ itemId: idSchema, ...lsaDueFields })
export type LsaDueInput = z.infer<typeof lsaDueInputSchema>
export const lsaDuePatchSchema = lsaDueInputSchema.omit({ itemId: true }).partial()
export type LsaDuePatch = z.infer<typeof lsaDuePatchSchema>

export const lsaDueFormSchema = lsaDuePatchSchema
  .extend({ kind: lsaDueKindSchema, mode: lsaDueModeSchema })
  .superRefine((v, ctx) => {
    if (v.kind === 'custom' && !(typeof v.customLabel === 'string' && v.customLabel.trim() !== '')) {
      ctx.addIssue({ code: 'custom', path: ['customLabel'], message: 'Name this date' })
    }
    if (v.mode === 'interval' && !v.intervalMonths) ctx.addIssue({ code: 'custom', path: ['intervalMonths'], message: 'Enter the interval in months' })
  })

export const markDoneInputSchema = z.object({
  /** Default: today's ship date (one tap; edit the log entry afterwards with `updateServiceLogEntry`). */
  date: ymdSchema.optional(),
  by: optionalText(200),
  note: optionalText(2000),
  /** Fixed-date dues: the new expiry date. */
  newExpiryDate: optionalYmd,
  /** When given, a date after it is refused. */
  today: ymdSchema.optional(),
})
export type MarkDoneInput = z.infer<typeof markDoneInputSchema>

export const serviceLogPatchSchema = z
  .object({
    doneDate: ymdSchema,
    doneBy: z.string().max(200).nullable(),
    note: z.string().max(2000).nullable(),
    /** Fixed-date dues, latest entry only: corrects the new expiry date. */
    newExpiryDate: ymdSchema,
  })
  .partial()
export type ServiceLogPatch = z.infer<typeof serviceLogPatchSchema>

// lsa_item -----------------------------------------------------------------

export const lsaItemInputSchema = z.object({
  shipId: idSchema,
  category: lsaCategorySchema.optional(),
  typeKey: presetKeySchema.nullable().optional(),
  customType: optionalText(200),
  location: z.string().max(200).optional(),
  quantity: z.number().int().min(0).max(100_000).optional(),
  serialNumber: optionalText(100),
  makeModel: optionalText(200),
  manufactureDate: optionalYmd,
  statusOverride: lsaStatusOverrideSchema.optional(),
  notes: optionalText(4000),
})
export type LsaItemInput = z.infer<typeof lsaItemInputSchema>
export const lsaItemPatchSchema = lsaItemInputSchema.omit({ shipId: true }).partial()
export type LsaItemPatch = z.infer<typeof lsaItemPatchSchema>

/** A finished item form: a type (preset or custom label) and a location. */
export const lsaItemFormSchema = lsaItemPatchSchema
  .extend({ location: z.string().trim().min(1, 'Location is required').max(200), quantity: z.number().int().min(1).max(100_000) })
  .superRefine((v, ctx) => {
    const hasPreset = typeof v.typeKey === 'string' && v.typeKey !== ''
    const hasCustom = typeof v.customType === 'string' && v.customType.trim() !== ''
    if (!hasPreset && !hasCustom) ctx.addIssue({ code: 'custom', path: ['typeKey'], message: 'Choose a type or enter one' })
  })

// checklist_template ---------------------------------------------------------

export const checklistTemplateInputSchema = z.object({
  shipId: idSchema,
  kind: lsaCategorySchema,
  frequency: checklistFrequencySchema,
  title: z.string().trim().min(1).max(200),
  presetKey: presetKeySchema.nullable().optional(),
  /** Lines to create with the template, in order. */
  items: z
    .array(z.object({ section: z.string().trim().max(100).nullable().optional(), text: z.string().trim().min(1).max(500), linkedTypeKey: presetKeySchema.nullable().optional() }))
    .max(100)
    .optional(),
})
export type ChecklistTemplateInput = z.infer<typeof checklistTemplateInputSchema>
export const checklistTemplatePatchSchema = z
  .object({ kind: lsaCategorySchema, frequency: checklistFrequencySchema, title: z.string().trim().min(1).max(200), position: z.number().int().min(0).max(10_000) })
  .partial()
export type ChecklistTemplatePatch = z.infer<typeof checklistTemplatePatchSchema>

export const checklistTemplateItemInputSchema = z.object({
  templateId: idSchema,
  section: z.string().trim().max(100).nullable().optional(),
  text: z.string().trim().min(1).max(500),
  linkedTypeKey: presetKeySchema.nullable().optional(),
  /** Insert at this 0-based position (default: at the end). */
  position: z.number().int().min(0).max(10_000).optional(),
})
export type ChecklistTemplateItemInput = z.infer<typeof checklistTemplateItemInputSchema>
export const checklistTemplateItemPatchSchema = z
  .object({ section: z.string().trim().max(100).nullable(), text: z.string().trim().min(1).max(500), linkedTypeKey: presetKeySchema.nullable() })
  .partial()
export type ChecklistTemplateItemPatch = z.infer<typeof checklistTemplateItemPatchSchema>

// checklist_record -----------------------------------------------------------

export const checklistRecordItemInputSchema = z.object({
  /** The template line answered (its text is snapshotted when `text` is not given). */
  templateItemId: idSchema.nullable().optional(),
  text: z.string().trim().min(1).max(500).optional(),
  result: checklistResultSchema,
  note: optionalText(2000),
  /** Defects only: the equipment it concerns (same ship). */
  lsaItemId: idSchema.nullable().optional(),
  /** Defects only: the defect text (default: the note, else the line's text). */
  defectDescription: z.string().trim().min(1).max(2000).optional(),
})
export type ChecklistRecordItemInput = z.infer<typeof checklistRecordItemInputSchema>

export const checklistRecordInputSchema = z.object({
  templateId: idSchema,
  performedDate: ymdSchema,
  performedTime: hhmmSchema.nullable().optional(),
  zoneOffsetMinutes: z.number().int().min(-14 * 60).max(14 * 60).optional(),
  performedBy: z.string().trim().min(1, 'Who did it is required').max(200),
  notes: optionalText(4000),
  items: z.array(checklistRecordItemInputSchema).min(1).max(200),
})
export type ChecklistRecordInput = z.infer<typeof checklistRecordInputSchema>

/** A started, unsaved checklist (`domain/checklistRun.ts` `ChecklistDraft`), as stored in a draft. */
export const checklistDraftSchema = z.object({
  templateId: idSchema,
  performedDate: ymdSchema.optional(),
  performedTime: hhmmSchema.nullable().optional(),
  performedBy: z.string().max(200).optional(),
  notes: z.string().max(4000).nullable().optional(),
  answers: z
    .array(
      z.object({
        templateItemId: idSchema.nullable(),
        section: z.string().max(100).nullable().optional(),
        text: z.string().max(500),
        result: checklistResultSchema.nullable(),
        note: z.string().max(2000).nullable().optional(),
        lsaItemId: idSchema.nullable().optional(),
        defectDescription: z.string().max(2000).optional(),
      }),
    )
    .max(200),
  startedAt: isoDateTimeSchema,
})

// defect -----------------------------------------------------------------------

export const defectInputSchema = z.object({
  shipId: idSchema,
  lsaItemId: idSchema.nullable().optional(),
  checklistRecordItemId: idSchema.nullable().optional(),
  openedDate: ymdSchema,
  description: z.string().trim().min(1, 'Describe the defect').max(2000),
})
export type DefectInput = z.infer<typeof defectInputSchema>
export const defectPatchSchema = z
  .object({
    lsaItemId: idSchema.nullable(),
    openedDate: ymdSchema,
    description: z.string().trim().min(1).max(2000),
    closedDate: ymdSchema.nullable(),
    closingNote: z.string().max(2000).nullable(),
  })
  .partial()
export type DefectPatch = z.infer<typeof defectPatchSchema>
export const closeDefectInputSchema = z.object({ closedDate: ymdSchema, closingNote: z.string().trim().min(1, 'Say how it was put right').max(2000) })
export type CloseDefectInput = z.infer<typeof closeDefectInputSchema>

// ship_certificate -------------------------------------------------------------

export const surveyWindowOverrideSchema = z
  .object({ anniversary: ymdSchema.optional(), opens: ymdSchema.optional(), closes: ymdSchema.optional(), doneDate: ymdSchema.optional() })
  .strict()
  .refine((v) => !(v.opens && v.closes && v.closes < v.opens), { path: ['closes'], message: 'A window must close after it opens' })
/** Window index as stored in the overrides map: "1" … "10". */
export const surveyWindowIndexSchema = z.string().regex(/^([1-9]|10)$/, 'Window index 1–10')
export const surveyWindowOverridesSchema = z.record(surveyWindowIndexSchema, surveyWindowOverrideSchema)

export const shipCertificateInputSchema = z.object({
  shipId: idSchema,
  typeKey: presetKeySchema.nullable().optional(),
  customName: optionalText(200),
  number: z.string().max(100).optional(),
  issuingAuthority: optionalText(200),
  issueDate: optionalYmd,
  expiryDate: optionalYmd,
  noExpiry: z.boolean().optional(),
  surveyMode: surveyModeSchema.optional(),
  intermediateYear: z.union([z.literal(2), z.literal(3)]).nullable().optional(),
  windowOverrides: surveyWindowOverridesSchema.optional(),
  notes: optionalText(4000),
})
export type ShipCertificateInput = z.infer<typeof shipCertificateInputSchema>
export const shipCertificatePatchSchema = shipCertificateInputSchema.omit({ shipId: true }).partial()
export type ShipCertificatePatch = z.infer<typeof shipCertificatePatchSchema>

/** A finished ship certificate form: a name (preset or custom), an expiry unless "No expiry", dates in order. */
export const shipCertificateFormSchema = shipCertificatePatchSchema.superRefine((v, ctx) => {
  const hasPreset = typeof v.typeKey === 'string' && v.typeKey !== ''
  const hasCustom = typeof v.customName === 'string' && v.customName.trim() !== ''
  if (!hasPreset && !hasCustom) ctx.addIssue({ code: 'custom', path: ['typeKey'], message: 'Choose a certificate or enter its name' })
  if (!v.noExpiry && !v.expiryDate) ctx.addIssue({ code: 'custom', path: ['expiryDate'], message: 'Expiry date is required (or tick "No expiry")' })
  if (!v.noExpiry && reversed(v.issueDate, v.expiryDate)) ctx.addIssue({ code: 'custom', path: ['expiryDate'], message: 'Expiry date is before the issue date' })
  if (v.surveyMode === 'annual_intermediate' && v.intermediateYear !== 2 && v.intermediateYear !== 3) {
    ctx.addIssue({ code: 'custom', path: ['intermediateYear'], message: 'Choose the 2nd or 3rd annual window' })
  }
})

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

const intRow = z.number().int()

export const lsaItemRowSchema = z.object({
  id: idSchema,
  ship_id: idSchema,
  category: z.enum(LSA_CATEGORIES),
  type_key: textOrNull,
  custom_type: textOrNull,
  location: z.string(),
  quantity: intRow,
  serial_number: textOrNull,
  make_model: textOrNull,
  manufacture_date: textOrNull,
  status_override: z.enum(LSA_STATUS_OVERRIDES),
  notes: textOrNull,
  ...timestampsRow,
})
export const lsaDueRowSchema = z.object({
  id: idSchema,
  ship_id: idSchema,
  item_id: idSchema,
  kind: z.enum(LSA_DUE_KINDS),
  custom_label: textOrNull,
  mode: z.enum(LSA_DUE_MODES),
  interval_months: intRow.nullable(),
  last_done_date: textOrNull,
  expiry_date: textOrNull,
  override_next_due: textOrNull,
  position: intRow,
  notes: textOrNull,
  ...timestampsRow,
})
export const lsaServiceLogRowSchema = z.object({
  id: idSchema,
  ship_id: idSchema,
  item_id: idSchema,
  due_id: idSchema,
  kind: z.enum(LSA_DUE_KINDS),
  done_date: z.string(),
  done_by: textOrNull,
  note: textOrNull,
  due_date_before: textOrNull,
  next_due_after: textOrNull,
  created_at: z.string(),
})
export const checklistTemplateRowSchema = z.object({
  id: idSchema,
  ship_id: idSchema,
  kind: z.enum(LSA_CATEGORIES),
  frequency: z.enum(CHECKLIST_FREQUENCIES),
  title: z.string(),
  preset_key: textOrNull,
  position: intRow,
  ...timestampsRow,
})
export const checklistTemplateItemRowSchema = z.object({
  id: idSchema,
  ship_id: idSchema,
  template_id: idSchema,
  position: intRow,
  section: textOrNull.optional(),
  text: z.string(),
  linked_type_key: textOrNull,
  ...timestampsRow,
})
export const checklistRecordRowSchema = z.object({
  id: idSchema,
  ship_id: idSchema,
  template_id: textOrNull,
  template_title: z.string(),
  kind: z.enum(LSA_CATEGORIES),
  frequency: z.enum(CHECKLIST_FREQUENCIES),
  performed_date: z.string(),
  performed_time: textOrNull,
  zone_offset_minutes: intRow,
  performed_by: z.string(),
  notes: textOrNull,
  ...timestampsRow,
})
export const checklistRecordItemRowSchema = z.object({
  id: idSchema,
  ship_id: idSchema,
  record_id: idSchema,
  template_item_id: textOrNull,
  position: intRow,
  section: textOrNull.optional(),
  text: z.string(),
  result: z.enum(CHECKLIST_RESULTS),
  note: textOrNull,
  ...timestampsRow,
})
export const defectRowSchema = z.object({
  id: idSchema,
  ship_id: idSchema,
  lsa_item_id: textOrNull,
  checklist_record_item_id: textOrNull,
  opened_date: z.string(),
  description: z.string(),
  closed_date: textOrNull,
  closing_note: textOrNull,
  ...timestampsRow,
})
export const shipCertificateRowSchema = z.object({
  id: idSchema,
  ship_id: idSchema,
  type_key: textOrNull,
  custom_name: textOrNull,
  number: z.string(),
  issuing_authority: textOrNull,
  issue_date: textOrNull,
  expiry_date: textOrNull,
  no_expiry: flag01,
  survey_mode: z.enum(SURVEY_MODES),
  intermediate_year: intRow.nullable(),
  window_overrides_json: z.string(),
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
  lsa_item: lsaItemRowSchema,
  lsa_due: lsaDueRowSchema,
  lsa_service_log: lsaServiceLogRowSchema,
  checklist_template: checklistTemplateRowSchema,
  checklist_template_item: checklistTemplateItemRowSchema,
  checklist_record: checklistRecordRowSchema,
  checklist_record_item: checklistRecordItemRowSchema,
  defect: defectRowSchema,
  ship_certificate: shipCertificateRowSchema,
  error_log: errorLogRowSchema,
  backup_log: backupLogRowSchema,
} as const
export type RowSchemaTable = keyof typeof rowSchemas
