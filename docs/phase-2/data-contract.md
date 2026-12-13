# Phase 2 data contract (Me: profile, certificates, sea service, contract tracker)

This is what the feature agents build on. Everything here is typed, validated with zod at the
repository boundary, tested, and works offline. Read `docs/architecture.md` §4 (database), §8
(backup) and §13 (helpers) first; this document only adds Phase 2.

Contents: 1 Schema v2 · 2 Repositories · 3 Presets · 4 Expiry engine · 5 Dashboard provider ·
6 Attachments · 7 Sea service and home leave · 8 Notifications · 9 CSV and PDF · 10 Settings ·
11 Demo seed · 12 Gotchas · 13 For the lead

---

## 1. Schema v2 (`src/data/db/migrations/002_me_register.ts`)

Migration `2_me_register`. Append-only; 001 is unchanged. Every new table is in `TABLES` and
`BACKUP_TABLES` (`src/data/db/tables.ts`), so backups export and restore it. Row types (`*Row`,
snake_case) and domain types (camelCase) are in `src/domain/types.ts`; row zod schemas in
`rowSchemas` (`src/domain/schemas.ts`). Dates are `YYYY-MM-DD` (`Ymd`), timestamps ISO UTC.

| Table | Columns (besides `id`, `created_at`, `updated_at`) | Notes |
|---|---|---|
| `ship` (altered) | `grt REAL`, `kw REAL` | Gross tonnage and main engine kW; contracts get them through their ship. |
| `person_profile` | `person_id` UNIQUE → person CASCADE; `date_of_birth`, `place_of_birth`, `nationality`, `sex`, `height_cm REAL`, `weight_kg REAL`, `blood_type`, `photo_attachment_id`, `address`, `mobile`, `email`, `crew_id`, `coverall_size`, `boilersuit_size`, `shoe_size` | 1:1 with person. Full name and rank stay on `person`. |
| `next_of_kin` | `person_id` → CASCADE; `name`, `relationship`, `address`, `phone`, `phone_alt`, `email`, `is_primary` 0/1, `notes` | 1..n; one primary per person. |
| `employer` | `person_id` → CASCADE; `kind` ('agency' \| 'principal'), `name`, `address`, `contact_person`, `phone`, `email`, `notes` | Manning agency and principal/company. Several per kind allowed (history); newest is "current". |
| `bank_account` | `person_id` → CASCADE; `bank_name`, `account_name`, `account_number`, `branch`, `swift`, `allotment_notes`, `is_primary` | Stored in clear; mask on screen with `maskSensitive` (`@/lib/format`) or the kit's `MaskedValue`. |
| `certificate` | `person_id` → CASCADE; `type_key` (preset key or NULL), `custom_type`, `category`, `number`, `title`, `issuing_authority`, `place_of_issue`, `training_centre`, `course_start_date`, `course_end_date`, `issue_date`, `expiry_date`, `no_expiry` 0/1, `revalidation_date`, `grade`, `workflow`, `original_location`, `original_location_note`, `superseded_by_id` → certificate ON DELETE SET NULL **DEFERRABLE INITIALLY DEFERRED**, `notes` | See §2.5. Indexes on person and superseded_by_id. |
| `sea_service_entry` | `person_id` → CASCADE; `vessel_name`, `vessel_type`, `flag`, `company`, `grt REAL`, `kw REAL`, `rank`, `sign_on_date`, `sign_off_date`, `notes` | Manual past service. |
| `home_leave_plan` | `person_id` → CASCADE; `assignment_id` → ship_assignment ON DELETE SET NULL; `leave_start_date`, `planned_leave_days INTEGER`, `leave_end_date`, `target_joining_date`, `notes` | Per person, optionally tied to a contract. |

Enumerations (`src/domain/types.ts`): `CERTIFICATE_CATEGORIES` = identity, competency, stcw, medical,
company, other · `CERTIFICATE_WORKFLOWS` = none, in_renewal, submitted_to_agency ·
`ORIGINAL_LOCATIONS` = with_me, agency, home, other · `CERTIFICATE_SCAN_KINDS` = front, back, pdf ·
`EMPLOYER_KINDS` = agency, principal.

Scans and the profile photo are rows in the existing `attachment` table:
certificate scans `owner_table = 'certificate'`, `owner_id = <certificate id>`, `kind` front/back/pdf;
profile photo `owner_table = 'person'`, `owner_id = <person id>`, `kind = 'photo'` (and its id in
`person_profile.photo_attachment_id`).

## 2. Repositories (`@/data/repositories`)

Same style as Phase 1: plain async functions, first argument `db: Executor` (a `Database` or the `tx`
of `db.transaction`), camelCase objects in and out, `ValidationError` on bad input, `NotFoundError`
for unknown ids on update/require. Patches: `undefined` = unchanged, `null` = cleared. Each file also
exports a grouped object (`*Repo`). Input types (`*Input`, `*Patch`) are re-exported from
`@/domain/schemas`; forms use the stricter `*FormSchema` there.

### 2.1 `personProfilesRepo` (`personProfiles.ts`)
```ts
getPersonProfile(db, personId): Promise<PersonProfile | null>          // null until first save
upsertPersonProfile(db, personId, patch: PersonProfilePatch): Promise<PersonProfile> // creates on first use; NotFoundError if no person
deletePersonProfile(db, personId): Promise<boolean>
personProfilesRepo = { get, upsert, delete }
// Form: personProfileFormSchema (e-mail, phone, blood type from BLOOD_TYPES; blanks allowed)
```

### 2.2 `nextOfKinRepo` (`nextOfKin.ts`)
```ts
listNextOfKin(db, personId): Promise<NextOfKin[]>        // primary first, then creation order
getNextOfKin(db, id) / requireNextOfKin(db, id)
createNextOfKin(db, input: NextOfKinInput): Promise<NextOfKin>   // the first contact becomes primary
updateNextOfKin(db, id, patch: NextOfKinPatch)                   // isPrimary: true clears the others
deleteNextOfKin(db, id): Promise<boolean>
// Form: nextOfKinFormSchema (name required)
```

### 2.3 `employersRepo` (`employers.ts`)
```ts
listEmployers(db, personId): Promise<Employer[]>          // agencies first, newest first within a kind
getEmployer / requireEmployer(db, id)
getCurrentEmployer(db, personId, kind: 'agency' | 'principal'): Promise<Employer | null>  // newest of the kind
createEmployer(db, input: EmployerInput)                  // kind required
updateEmployer(db, id, patch: EmployerPatch)
deleteEmployer(db, id): Promise<boolean>
// Form: employerFormSchema (name required)
```

### 2.4 `bankAccountsRepo` (`bankAccounts.ts`)
```ts
listBankAccounts(db, personId)                // primary first
getBankAccount / requireBankAccount(db, id)
createBankAccount(db, input: BankAccountInput) // the first account becomes primary
updateBankAccount(db, id, patch)               // isPrimary: true clears the others
deleteBankAccount(db, id): Promise<boolean>
// Form: bankAccountFormSchema (bank name required, SWIFT/BIC 8 or 11, account number [A-Za-z0-9 -])
```

### 2.5 `certificatesRepo` (`certificates.ts`)
```ts
listCertificates(db, personId, { includeSuperseded?: boolean } = {}): Promise<Certificate[]>
    // current records only by default; soonest expiry first, "No expiry"/undated last
listActiveCertificates(db): Promise<Certificate[]>        // every person, not superseded (alerts, dashboard, exports)
getCertificate(db, id) / requireCertificate(db, id)
createCertificate(db, input: CertificateInput): Promise<Certificate>
    // category defaults to the preset's (else 'other'); unknown typeKey → ValidationError;
    // noExpiry: true together with an expiryDate → ValidationError
updateCertificate(db, id, patch: CertificatePatch): Promise<Certificate>
    // noExpiry: true clears expiryDate; a new expiryDate clears noExpiry
setCertificateWorkflow(db, id, workflow: 'none' | 'in_renewal' | 'submitted_to_agency')
certificateRenewalDraft(old: Certificate): CertificateInput
    // what the Renew form starts with: type, number, title, authority, place, centre, grade,
    // noExpiry, original location. Dates, notes and workflow start empty.
renewCertificate(db, id, values: CertificatePatch = {}): Promise<{ previous: Certificate; current: Certificate }>
    // one transaction: create new from draft+values, set old.supersededById = new.id, old.workflow = 'none'.
    // Renewing an already-renewed record → AppError code 'conflict'.
getRenewalHistory(db, id): Promise<Certificate[]>         // older versions, newest first (whole chain)
listCertificateScans(db, id): Promise<Attachment[]>       // front / back / pdf rows
deleteCertificate(db, id): Promise<{ deleted: boolean; attachmentIds: string[] }>
    // removes the scans' rows too and returns their ids; files are NOT touched → use
    // deleteCertificateAndFiles (§6). The renewal chain stays intact: the version it superseded is
    // re-linked to its successor in the same transaction. Only deleting the current head makes the
    // previous version current again; deleting a middle or the oldest version just drops it from history.
// Form: certificateFormSchema — type (preset or custom label), number, issue date, expiry date unless
// noExpiry, expiry ≥ issue, course end ≥ start. Issues carry `path` for field errors.
```
Status is never stored: compute it with §4. `workflow` is stored and shown beside the status.

### 2.6 `seaServiceEntriesRepo` (`seaServiceEntries.ts`)
```ts
listSeaServiceEntries(db, personId)   // newest sign-on first, undated last
getSeaServiceEntry / requireSeaServiceEntry(db, id)
createSeaServiceEntry(db, input) / updateSeaServiceEntry(db, id, patch) / deleteSeaServiceEntry(db, id)
// Form: seaServiceEntryFormSchema (vessel, rank, sign-on and sign-off required, in order)
// seaServiceEntryFormSchemaAt(today): the same, and the sign-off may not be after today
```
Ships: `shipInputSchema` / `shipsRepo.create|update` accept `grt` and `kw` (number ≥ 0 or null).

### 2.7 `homeLeavePlansRepo` (`homeLeavePlans.ts`)
```ts
listHomeLeavePlans(db, personId)                   // newest leave start first
getHomeLeavePlan / requireHomeLeavePlan(db, id)
getHomeLeavePlanForAssignment(db, assignmentId)    // newest plan tied to that contract
getLatestHomeLeavePlan(db, personId)
createHomeLeavePlan(db, input) / updateHomeLeavePlan(db, id, patch) / deleteHomeLeavePlan(db, id)
    // assignmentId must be a contract of the same person (ValidationError otherwise)
// Form: homeLeavePlanFormSchema (end ≥ start, joining ≥ start)
```

### 2.8 Changed Phase 1 functions
- `deletePerson` also removes the attachment rows of the person's certificates and photo (files: use
  `deletePersonAndFiles`, §6).
- `createBackupService(db, deps)` now carries attachment files by default (§6.4).
- `src/app/repos.ts` (the `useRepos()` groups) is unchanged: import the new `*Repo` objects from
  `@/data/repositories` directly, or ask the lead to add them to `repos`.

## 3. Certificate presets (`@/domain/certificatePresets`)

```ts
interface CertificatePreset { key: string; category: CertificateCategory; labelKey: string; sixMonthRule: boolean; isCourse: boolean }
CERTIFICATE_PRESETS: readonly CertificatePreset[]       // list order = picker order
getCertificatePreset(key): CertificatePreset | null
isCertificatePresetKey(key): boolean
presetsByCategory(category): CertificatePreset[]
categoryLabelKey(category): string                      // 'certificates:categories.<c>'
followsSixMonthRule(cert): boolean                      // passport/visa presets, or custom identity labels mentioning passport/visa
isCourseType(cert): boolean                             // show training centre + course dates
certificateTypeLabel(cert, t): string                   // custom label wins, else t(preset.labelKey), else "Document"
```
Keys (stable, stored): identity `passport`*, `sirb`, `sid`, `visa_us_c1d`*, `visa_schengen`*,
`visa_other`*, `national_id`, `flag_seaman_book` · competency `coc`, `coe`, `gmdss_goc`,
`ecdis_generic`, `ecdis_type_specific` · stcw `bt`, `pscrb`, `aff`, `mefa`, `meca`, `sso`, `sdsd`,
`radar_arpa`, `brm`, `btm`, `erm`, `stcw_other` · medical `medical`, `yellow_fever`,
`vaccination_other`, `drug_alcohol_test` · company `company_training`, `familiarisation`, `contract`.
(* = `sixMonthRule`.) Custom types: `typeKey: null` + `customType` label + a `category`
(or `stcw_other` with a custom label).

i18n: namespace `certificates` (`src/i18n/locales/en/certificates.json`; Filipino partial). Keys:
`types.<key>`, `categories.<c>`, `status.<valid|expiring_soon|expired|no_expiry>`, `reason.<reason>`,
`workflow.<w>`, `originalLocation.<l>`, `scanKind.<k>`, `nextContract.<reason>` (`{{date}}`),
`scanErrors.<reason>`, `notifications.*`. Use `t('certificates:types.passport')` or
`useTranslation('certificates')`. Screen text belongs in your feature's own JSON file.

## 4. Expiry engine (`@/domain/expiry`, pure)

All dates are ship-time `Ymd`. Get "today" with `todayYmd(settings.time.zoneOffsetMinutes)` from
`@/lib/dates`. `alerts` is the `alerts` setting.

```ts
certificateStatus(cert, today: Ymd, alerts: { monthsBefore: number[]; onDay: boolean }): CertificateStatus
// {
//   status: 'valid' | 'expiring_soon' | 'expired' | 'no_expiry'
//   kind: StatusKind                 // valid→ok, expiring_soon→due, expired→overdue, no_expiry→ok, missing date→neutral
//   reason: 'no_expiry' | 'missing_date' | 'invalid_date' | 'expired' | 'due_today' | 'alert_window' | 'six_month_rule' | 'valid'
//   daysLeft: number | null          // negative once expired
//   dueDate: Ymd | null; dueKind: 'expiry' | 'revalidation' | null
//   windowMonths: number | null      // tightest window entered
//   nextAlertDate: Ymd | null        // null for superseded records
//   superseded: boolean; workflow: CertificateWorkflow
// }
alertDates(cert, alerts): AlertDate[]          // [{ date, months (null = on the day), dueKind, dueDate }], oldest first; [] for no-expiry/superseded/undated
documentsForNextContract(certs, until: Ymd, { today?, includeMissingDates? = true }): NextContractIssue[]
// [{ certificate, reason: 'expired' | 'expires_before' | 'six_month_rule' | 'missing_date', dueDate, dueKind, daysShort }]
// `until` = current contract's plannedSignOffDate, or the home-leave plan's target joining date
// (homeLeaveSummary(...).documentsCheckDate). Valid on `until` itself passes. Passports/visas need
// 6 calendar months left at `until`. "No expiry" and superseded records always pass.
certificateDueDate(cert), windowsFor(cert, alerts), statusKindOf(status), certificateStatusRank(status)
// certificateDueDate is null when a non-empty expiry is not a calendar date, even with a valid
// revalidation date: the status then reads reason 'invalid_date' (never silently ignored).
toKitHealth(status)   // 'expiring_soon' → 'expiringSoon', 'no_expiry' → 'noExpiry' (kit's CertificateHealth)
toKitWorkflow(w)      // 'in_renewal' → 'inRenewal', 'submitted_to_agency' → 'submittedToAgency', 'none' → null
```
Rules: expired from the day after the due date; the due date itself is expiring soon (0 days);
expiring soon from the start of the widest window (months are calendar months, clamped to month
ends: 31 Mar − 1 month = 28 Feb); passports/visas also from 6 months before. The due date is the
expiry date or the revalidation date, whichever is earlier (see §13 question 1).

## 5. Dashboard provider (`@/data/certificates/dashboardProvider`)

```ts
certificatesProvider: DashboardItemsProvider            // default instance; titles via i18next
createCertificatesProvider({ label?: (cert) => string, personId?: string, redactCustom?: boolean | (() => boolean) }): DashboardItemsProvider
redactedCertificateLabel(cert)  // preset name, else "Document" (never the custom text)
certificateHref(id) // '/me/certificates/<id>'
```
While the Me lock is engaged (`lockStore.getState().locked.me`, read at each query; override with
`redactCustom`), titles never show a custom type label: preset name, else "Document". Home should
re-query when the lock changes (include `useLockStore(selectLocked('me'))` in its effect key).
`overdue` = expired; `expiringSoon` = inside `windowMonths` (or 6 months for passports/visas);
superseded excluded; `daysLeft` from the engine; `href` `/me/certificates/<id>`. Not wired: the Home
feature wraps the Dashboard in
`<DashboardItemsContext.Provider value={combineProviders(certificatesProvider)}>`.

## 6. Attachments (`@/data/attachments`)

### 6.1 File store
```ts
interface AttachmentFileStore {
  kind: 'android' | 'web' | 'memory'
  write(id, bytes): Promise<void>; read(id): Promise<Bytes | null>; remove(id): Promise<void>; list(): Promise<string[]>
}
getDefaultAttachmentStore()        // Android: Filesystem Directory.Data 'attachments/<id>'; web: IndexedDB 'seafarer-attachments'
setDefaultAttachmentStore(store | null)   // tests / previews
new MemoryAttachmentStore()        // tests; `.files` is a Map you can inspect
AndroidAttachmentStore, WebAttachmentStore, createAttachmentStore()
```
Ids must match `[A-Za-z0-9_-]{1,64}` (else `AttachmentError('invalid_id')`).

### 6.2 Preparing a picked file
```ts
prepareScan({ bytes, fileName, mime? }, { maxBytes?, maxInputBytes?, maxEdge?, quality?, encoder? }): Promise<PreparedFile>
// PDF → unchanged (≤ 10 MiB). Image → JPEG, longest side ≤ 2000 px, quality 0.82 (EXIF dropped, white behind alpha).
// → { bytes, mime, fileName ('scan.jpg' / 'scan.pdf'; the picked name is never kept), compressed, width?, height? }
sniffType(bytes), fitWithin(w, h, maxEdge), MAX_ATTACHMENT_BYTES (10 MiB), MAX_IMAGE_INPUT_BYTES (40 MiB), SCAN_MAX_EDGE, SCAN_JPEG_QUALITY
```
Errors: `AttachmentError` with `reason` 'too_large' (`details.limitBytes`, `details.sizeBytes`) |
'unsupported_type' | 'decode_failed' | 'invalid_id' | 'storage'. Show
`t('certificates:scanErrors.' + err.reason)`. The default encoder uses `createImageBitmap` +
canvas (browser/WebView only); tests inject `encoder`.

### 6.3 Rows + files together
```ts
saveCertificateScan(db, store, { certificateId, kind: 'front'|'back'|'pdf', bytes, fileName, mime }): Promise<Attachment>
saveAttachmentFile(db, store, { ownerTable, ownerId, kind, fileName, mime?, id?, bytes })  // computes size + sha256; file first, row second
replaceAttachmentFile(db, store, input)       // replaces the owner's attachment of the same kind (e.g. a new 'front')
readAttachmentFile(db, store, id): Promise<{ attachment, bytes } | null>
verifyAttachmentFile(db, store, id): Promise<boolean>  // sha256 check
deleteAttachmentFile(db, store, id)
deleteCertificateAndFiles(db, store, certificateId): Promise<{ deleted, attachmentIds, failedFiles }>
deletePersonAndFiles(db, store, personId)
setProfilePhoto(db, store, personId, { bytes, fileName, mime }) / clearProfilePhoto(db, store, personId)
findOrphans(db, store): Promise<{ rowsWithoutOwner, filesWithoutRow, rowsWithoutFile }>
cleanupOrphans(db, store)   // deletes rows whose owner is gone + files with no row; never deletes rows missing only their file
attachmentBackupDeps(store) // { readAttachment, writeAttachment }
```
Stored names are generic: `saveAttachmentFile` (and so every save, replace and the profile photo) stores
`genericAttachmentFileName(kind, mime, pickedName)` = `<kind>.<ext>` (`front.jpg`, `pdf.pdf`,
`photo.jpg`), so a picked name like `passport_P1234567A.pdf` never reaches the database, backups or
share names.
Typical scan flow: pick → `prepareScan` → `saveCertificateScan(db, getDefaultAttachmentStore(), …)`.
Viewer: `readAttachmentFile` → `URL.createObjectURL(new Blob([bytes], { type: attachment.mime }))`
(revoke it on unmount).

### 6.4 Backups
`createBackupService(db, deps)` gained `attachmentStore?: AttachmentFileStore | null` (default: the
platform store). Backups include every scan and photo (`attachments/<id>` in the ZIP); a restore
writes them back and then deletes stored files no restored row references. `null` turns files off.
Owner decision: automatic backups stay unencrypted and include scans.

## 7. Sea service and home leave (pure)

`@/domain/seaService`:
```ts
serviceSpan(signOn, signOff, today)       // identical to src/features/me/seaService.ts (tested for parity)
mergeSeaService(assignments, ships, entries, today): SeaServiceRecord[]
// { key 'assignment:<id>'|'manual:<id>', source, sourceId, vesselName, vesselType, flag, company, imo, grt, kw,
//   rank, signOnDate, signOffDate, isCurrent, days (inclusive, null if unknown), endDate }
// No future service: every period ends at today at the latest (a sign-off typed in the future is
// capped); a period that starts after today has days 0, endDate null, and is not in undatedKeys.
seaServiceDatesError(signOn, signOff, today): 'reversed' | 'future' | null   // for the entry form
seaServiceTotals(records, { targetMonths, countingRanks }): SeaServiceTotals
// { totalDays (each day once), sumOfRecordDays, byRank: [{ rank, days, records, countsTowardTarget }],
//   overlaps: [{ a, b, from, to, days }], countingDays, undatedKeys,
//   target: null | { targetMonths, targetDays, countedDays, remainingDays, progress 0–1, reached } }
rankCounts(rank, countingRanks), daysToMonths(days), DAYS_PER_MONTH = 30.4375
```
Days are inclusive (Phase 1 rule). Overlapping days count once and go to the record that started
first, so rank totals add up to `totalDays`; show `overlaps` as a warning. `target` is null while
`seaService.targetMonths` is null (no default, owner decision).

`@/domain/homeLeave`:
```ts
leaveEndDate(plan)                          // explicit end, else start + days − 1
homeLeaveSummary(plan, today): { phase: 'before'|'on_leave'|'after'|null, leaveStart, leaveEnd, totalDays,
                                  daysRemaining, daysToJoining, documentsCheckDate }
```
"Which documents expire before the next joining":
`documentsForNextContract(activeCerts, summary.documentsCheckDate, { today })`.

## 8. Expiry notifications (`@/data/platform/certificateAlerts`)

```ts
rescheduleCertificateAlerts(db, deps?): Promise<{ scheduled, cancelled, skipped?: 'web' | 'permission' | 'error' }>
cancelCertificateAlerts(deps?)
planCertificateAlerts(certs, settings, now, text, typeLabel, limit = 200)   // pure; used by the above
certificateAlertId(certId, date), isCertificateAlertId(id), shipTimeToInstant(date, hour, offsetMinutes), makeAlertText(t)
```
Passes never overlap: a call made while one runs waits, and every call made meanwhile shares one
follow-up pass that reads the database afresh; the records are read again after the permission prompt.
Every alert is inexact (`isExactNotification: false`); the manifest removes `SCHEDULE_EXACT_ALARM`.
Settings changes (`alerts`, `time`, `certificates`) reschedule by themselves: `SettingsProvider` calls the
debounced `requestAlertsReschedule(db)` (`@/data/platform/alertsRescheduler`). Taps on an alert open
`/me/certificates/<id>` (boot listener → navigation bridge `@/app/providers/navigationBridge`).
Call `rescheduleCertificateAlerts(db)` (fire and forget, it never throws) after a certificate is
created, edited, renewed or deleted, after a restore, at boot, and when `alerts`, `certificates` or
`time` settings change. It cancels pending certificate alerts (own id range 100 000 000 – 1 999 999 999,
the backup reminder is untouched) and schedules each future alert date at `certificates.notifyHour`
ship time. It asks for notification permission (once, Android 13+) only when there is something to
schedule. Text: "Passport expires in 3 months" / "… expires today" / revalidation variants — the type
label only, never numbers or names. Web: no-op (`skipped: 'web'`). `extra.certificateId` is set so a
tap handler can open `/me/certificates/<id>`.

## 9. Export helpers

### 9.1 CSV (`@/lib/csv`)
```ts
toCsv(rows: CsvValue[][], { eol? = '\r\n' }): string        // RFC 4180
toCsvBytes(rows, { bom? = true }): Uint8Array               // UTF-8 + BOM for Excel
csvCell(value), escapeFormula(text), CSV_MIME, UTF8_BOM
```
Text cells starting with `= + - @ TAB CR`, also after leading whitespace (`" =1"`), get a leading `'`
(CSV injection); numbers stay numbers.

### 9.2 PDF (`@/lib/pdf`, pdf-lib + @pdf-lib/fontkit, MIT)
Import lazily: `const { createPdf } = await import('@/lib/pdf')` (≈1.5 MB with fonts; keep it out of
the main bundle).
```ts
const pdf = await createPdf({ title?, generatedOn: string /* formatted date */, footer?: (page, count) => ({ left, right }),
                              margins?, fontSize? = 10, landscape?, fonts?, now? })
pdf.heading(text, level 1 | 2 | 3)
pdf.text(text, { size?, bold?, tone?: 'normal' | 'muted', after? })
pdf.keyValues([[label, value], …], { columns?: 1 | 2, labelFraction?, size? })   // '' prints '–'
pdf.table({ columns: [{ header, width (weight), align? }], rows: string[][], size?, zebra? })
    // wraps cells, repeats the header on every page, never splits a row
await pdf.image(bytes /* JPEG or PNG */, { width, height, align?, advance? = true, border? })
pdf.spacer(pt), pdf.newPage(), pdf.ensureSpace(pt), pdf.contentWidth, pdf.remaining, pdf.fontMode
const bytes = await pdf.save()   // draws footers: "Generated by Seafarer Assistant on <date>" | "Page n of m"
```
Pass a translated `footer` for Filipino. A4 portrait by default. Fonts: Atkinson Hyperlegible Next
Regular and Bold embedded and subset (selectable text; ñ, accents, Latin Extended work). Characters
the font lacks print as "?" (the peso sign prints "PHP "). If embedding ever fails the builder falls
back to Helvetica and reports `fontMode: 'standard'`.

### 9.3 Saving and sharing (`@/data/platform/files`)
```ts
saveExportFile(fileName, bytes, mime, deps?): Promise<{ fileName, uri?, downloaded }>
    // Android: Documents/SeafarerAssistant/Exports/<name> (visible in Files); web: download
shareExportFile(fileName, bytes, mime, { title?, dialogTitle? }, deps?): Promise<boolean>
    // Android: a copy in Cache/share/<name>; deleted at once when not shared, else by the boot sweep
    // (sweepShareCopies, older than a day: the receiving app may read it after the sheet closes)
sweepShareCopies(deps?), removeTempFile(path)   // boot maintenance; the camera's temp JPEG
    // Android: share sheet (false if closed); web: download, returns false
safeExportFileName(name), downloadBytes(name, bytes, mime), EXPORTS_DIR, PDF_MIME (from @/lib/pdf), CSV_MIME (from @/lib/csv)
```

## 10. Settings (`@/domain/settings`; included in backups like every setting)

| Key | Value | Default |
|---|---|---|
| `seaService` | `{ targetMonths: number \| null (0–600), countingRanks: string[] (≤ 20) }` | `{ targetMonths: null, countingRanks: ['Third Officer', '3rd Officer', '3/O'] }` |
| `certificates` | `{ notifyHour: 0–23 }` | `{ notifyHour: 9 }` |

Read with `useSettings()` / `getSetting(db, 'seaService')`, write with `patchSetting`.

## 11. Demo seed (`?seed=demo`, `src/app/seed.ts`)

Adds to the Phase 1 demo (Sample Officer, MV Example Carrier, now GRT 32 000 / 9 000 kW):
profile (born 1998-03-14, Sample City, Filipino, 172 cm, 70 kg, O+, CREW-000000, sizes L/L/42,
sample.officer@example.com), next of kin "Sample Relative" (Mother), agency "Example Manning Agency
Inc.", principal "Example Shipping Co. Ltd.", bank "Example Bank" 000123456789 (SWIFT EXMPPHM1),
15 certificate records (`demoCertificates(today)`): passport P0000000A expiring in 8 months (valid
today, fails the next-contract check by the 6-month rule), SIRB (original at agency), US C1/D visa,
COC with a renewal history (old COC superseded), COE expiring in 50 days (submitted to agency),
GOC, ECDIS, BT, PSCRB, AFF expired 12 days ago (in renewal), medical expiring in 20 days, yellow
fever (no expiry), drug and alcohol test, company familiarisation (custom label). Scans: passport
front + back, COC front, medical front, profile photo — code-drawn "SAMPLE" PNG cards
(`@/lib/placeholderImage`). Two manual sea-service entries (Deck Cadet, Third Officer), a home-leave
plan after the current contract (60 days, joining 75 days after leave start), and
`seaService.targetMonths = 12` (demo only).

## 12. Gotchas

- **Inside `db.transaction(fn)` use only the `tx` argument.** A call through `db` waits on the
  operation lock the transaction holds and fails after 10 s ("use the tx argument"). Every repository
  function accepts `tx`. Never call an attachment-service function that writes files from inside a
  transaction: those take `db`, write files, and run their own transaction.
- `withTransaction` nests by running inline when given a `tx`; it is not a savepoint, so an error
  in an inner call rolls back the whole outer transaction.
- Renewal links are checked at COMMIT (deferred FK): inside one transaction you may insert the old
  record before the new one (restore relies on this).
- `deleteCertificate` returns an object, not a boolean, and does not delete files: use
  `deleteCertificateAndFiles`.
- `listCertificates` hides superseded records; pass `{ includeSuperseded: true }` for the history view
  (or use `getRenewalHistory`).
- "No expiry" records store `expiryDate: null`; do not show a stored date for them.
- Ship time: compute "today" once per render from the `time` setting; never `new Date()` in domain code.
- `seaService.targetMonths` may be null: show "Set a target" instead of a figure.
- Bank numbers are in clear in the database and backups; mask in the UI only.
- Attachment bytes are `Uint8Array<ArrayBuffer>` (`Bytes`): pass them straight to `new Blob([bytes])`.
- `cleanupOrphans` must not run while a save is in progress (a just-written file looks orphaned for a
  moment); run it at boot or after a restore.
- The kit spells statuses in camelCase (`expiringSoon`); convert with `toKitHealth` / `toKitWorkflow`.
- `src/features/me/seaService.ts` (Phase 1) is unchanged; `@/domain/seaService` re-implements the same
  rule (tested equal). The Me feature can switch its import when it next edits that file.

## 13. For the lead

1. Open question for the owner: a revalidation/refresher date earlier than the expiry date drives
   the status and alerts (reason text "due for revalidation"). "No expiry" ignores it.
2. Licences screen (`src/features/settings/licences.ts`) should add: pdf-lib (MIT), @pdf-lib/fontkit
   (MIT), and their bundled dependencies @pdf-lib/standard-fonts (MIT), @pdf-lib/upng (MIT),
   pako (MIT and Zlib), tslib (0BSD). The PDF fonts are Atkinson Hyperlegible Next (OFL-1.1, already
   listed); the static TTFs are generated by `scripts/make-pdf-fonts.py` and ship with `OFL.txt`.
3. Wiring left to features/the lead: `certificatesProvider` on the Dashboard;
   `rescheduleCertificateAlerts` at boot and after saves; optionally `cleanupOrphans(db,
   getDefaultAttachmentStore())` at boot; new repo groups in `src/app/repos.ts` if screens use
   `useRepos()`.
