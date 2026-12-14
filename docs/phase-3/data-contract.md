> **Removed on 14 Dec 2026 by owner decision.** The owner removed every Phase 3 ship feature (LSA/FFA
> register, inspection checklists, defects, ship certificates and ship reports); see
> `docs/scope-change-2026-12-14.md`. Migration 4 (`src/data/db/migrations/004_remove_ship_register.ts`)
> drops the tables listed here. This document is kept for history only: nothing in it is built.

# Phase 3 data contract (Ship: LSA/FFA register, checklists, defects, ship certificates)

This is what the UI agents build on. Everything here is typed, validated with zod at the
repository boundary, tested, and works offline. Read `docs/architecture.md` §4, §8 and §13 and
`docs/phase-2/data-contract.md` first; this document only adds Phase 3. The binding scope is
`docs/phase-3/brief.md`; the craft rules in `docs/design/craft-rules.md` apply to all text.

Contents: 1 Schema v3 · 2 Repositories · 3 Presets · 4 Default checklists · 5 Due and survey engine ·
6 Running a checklist · 7 Files · 8 Dashboard provider · 9 Alerts · 10 Reports · 11 Settings ·
12 Demo seed · 13 Gotchas · 14 For the lead and the owner

---

## 1. Schema v3 (`src/data/db/migrations/003_ship_register.ts`)

Migration `3_ship_register`. Append-only; 001 and 002 are unchanged. Every new table is in `TABLES`
and `BACKUP_TABLES` (`src/data/db/tables.ts`, parents before children), so backups carry it and the
orphan clean-up checks it. Row types (`*Row`) and domain types are in `src/domain/types.ts`; row
schemas in `rowSchemas` (`src/domain/schemas.ts`). Dates `YYYY-MM-DD` (ship date), timestamps ISO UTC.

**Every table has `ship_id → ship ON DELETE CASCADE`.** Ship records belong to the ship, never to the
person. Children also reference their parent *together with* `ship_id` (composite FK on a UNIQUE
`(id, ship_id)` index), so a due, a log entry or a checklist line can never point at another ship's parent.

| Table | Columns (besides `id`, `ship_id`, `created_at`, `updated_at`) | Notes |
|---|---|---|
| `lsa_item` | `category` ('lsa' \| 'ffa'), `type_key` (preset or NULL), `custom_type`, `location` ('' allowed), `quantity INTEGER` (default 1), `serial_number`, `make_model`, `manufacture_date`, `status_override` ('none' \| 'out_of_service' \| 'landed_for_service'), `notes` | One item per location for counted types. Photo = attachment. |
| `lsa_due` | `item_id` (+ship) → lsa_item CASCADE; `kind` (see §3), `custom_label`, `mode` ('interval' \| 'expiry'), `interval_months`, `last_done_date`, `expiry_date`, `override_next_due`, `position`, `notes` | Tracked dates of an item. Status is computed, never stored. |
| `lsa_service_log` | `item_id` → lsa_item CASCADE; `due_id` (+ship) → lsa_due CASCADE; `kind` (snapshot), `done_date`, `done_by`, `note`, `due_date_before`, `next_due_after` (no `updated_at`) | One row per "Mark done", so history survives. |
| `checklist_template` | `kind` ('lsa' \| 'ffa'), `frequency` ('weekly' \| 'monthly'), `title`, `preset_key` (`lsa_weekly` … or NULL), `position` | Per ship. |
| `checklist_template_item` | `template_id` (+ship) → template CASCADE; `position`, `section` (heading or NULL), `text`, `linked_type_key` (LSA/FFA preset key or NULL) | Ordered lines, optionally under section headings (craft rule F16). |
| `checklist_record` | `template_id` → template ON DELETE SET NULL; `template_title`, `kind`, `frequency` (snapshots), `performed_date` (ship date), `performed_time` ('HH:mm' ship time or NULL), `zone_offset_minutes`, `performed_by` (name as typed), `notes` | A dated record. |
| `checklist_record_item` | `record_id` (+ship) → record CASCADE; `template_item_id` → template item SET NULL; `position`, `section`, `text` (snapshots), `result` ('ok' \| 'defect' \| 'na'), `note` | Photo = attachment. |
| `defect` | `lsa_item_id` → lsa_item SET NULL, `checklist_record_item_id` → record item SET NULL, `opened_date`, `description`, `closed_date` (NULL = open), `closing_note` | Survives deletion of the equipment or the record. |
| `ship_certificate` | `type_key` (preset or NULL), `custom_name`, `number`, `issuing_authority`, `issue_date`, `expiry_date`, `no_expiry` 0/1, `survey_mode` ('none' \| 'annual' \| 'annual_intermediate'), `intermediate_year` (2 \| 3 \| NULL), `window_overrides_json` (default '{}'), `notes` | Scans = attachments. |

Attachments (existing `attachment` table): `owner_table` 'lsa_item' (kind 'photo'),
'checklist_record_item' ('photo'), 'defect' ('photo'), 'ship_certificate' ('front' | 'back' | 'pdf').
`SHIP_ATTACHMENT_OWNERS` / `SHIP_ATTACHMENT_KINDS` in `@/domain/types`.

`window_overrides_json` = `SurveyWindowOverrides` = `{ "<index 1–10>": { anniversary?, opens?, closes?, doneDate? } }`.

## 2. Repositories (`@/data/repositories`)

Same style as Phases 1–2: plain async functions, first argument `db: Executor` (a `Database` or the
`tx`), camelCase in and out, `ValidationError` on bad input, `NotFoundError` for unknown ids,
`AppError('conflict')` where stated. Patches: `undefined` = unchanged, `null` = cleared. Input types
(`*Input`, `*Patch`) and stricter `*FormSchema`s are in `@/domain/schemas`. Every file also exports a
grouped `*Repo` object.

### 2.1 `lsaItemsRepo` (`lsaItems.ts`)
```ts
listLsaItems(db, shipId, { category? }): Promise<LsaItem[]>        // LSA before FFA, then location (natural, case-insensitive), then creation
listLsaItemsWithDues(db, shipId, { category? }): Promise<LsaItemWithDues[]>   // { item, dues } (2 queries)
getLsaItem / requireLsaItem(db, id); getLsaItemWithDues(db, id)
createLsaItem(db, input: LsaItemInput, { dues?: 'preset' | 'none' | LsaDueDraft[] } = {}): Promise<{ item, dues }>
    // one transaction; default dues = the preset's (intervals pre-filled, marked verify, craft rule E19)
    // category follows the preset (custom types default 'lsa'); a contradicting category → ValidationError
    // unknown preset → ValidationError; unknown ship → NotFoundError; serial is trimmed
updateLsaItem(db, id, patch): Promise<LsaItem>        // new preset → its category; dues are NOT changed
setLsaItemStatusOverride(db, id, 'none' | 'out_of_service' | 'landed_for_service')
listLsaLocations(db, shipId): Promise<string[]>       // distinct, sorted (location picker, recognition over recall)
findLsaItemsBySerial(db, shipId, serial)              // any case, spaces/dashes/dots/slashes ignored (Postel)
normalizeSerial(serial): string                       // 'ab-12 34' → 'AB1234'
countLsaItems(db, shipId); listLsaItemPhotos(db, id)
deleteLsaItem(db, id): Promise<{ deleted, attachmentIds }>   // dues + log cascade; defects stay (link cleared). Use deleteLsaItemAndFiles.
// Form: lsaItemFormSchema (type or custom label, location required, quantity ≥ 1)
```

### 2.2 `lsaDuesRepo` (`lsaDues.ts`)
```ts
listLsaDues(db, itemId); listLsaDuesForShip(db, shipId); getLsaDue / requireLsaDue
createLsaDue(db, { itemId, kind, customLabel?, mode?, intervalMonths?, lastDoneDate?, expiryDate?, overrideNextDue?, notes? })
    // appended; mode defaults to the kind's usual mode; ship copied from the item
updateLsaDue(db, id, patch); deleteLsaDue(db, id): boolean
reorderLsaDues(db, itemId, orderedIds)                // must be exactly the item's due ids
presetDueDrafts(typeKey): LsaDueDraft[]
markLsaDueDone(db, dueId, input: MarkDoneInput = {}, { now? }): Promise<{ due, log }>
    // ONE CALL (craft rules E15, F20). input: { date? (default today's ship date from the `time` setting),
    //   by?, note?, newExpiryDate? (required for fixed-date dues), today? }
    // one transaction: last_done = date (interval) or expiry = newExpiryDate (fixed), override cleared,
    // log row written. Future date → ValidationError.
updateServiceLogEntry(db, logId, { doneDate?, doneBy?, note?, newExpiryDate? }): Promise<{ due, log }>
    // "editable afterwards": on the due's latest entry the due follows (interval: last done; fixed: newExpiryDate)
listServiceLog(db, { itemId? | dueId?, limit? })      // newest done date first
deleteServiceLogEntry(db, id)                          // history only; the due's dates are not changed
shipToday(db, now?): Promise<Ymd>                      // today's ship date from settings
// Form: lsaDueFormSchema (custom kind needs a label; interval mode needs months)
```

### 2.3 `checklistTemplatesRepo` / `checklistRecordsRepo` (`checklists.ts`)
```ts
// templates
listChecklistTemplates(db, shipId); countChecklistTemplates; getChecklistTemplate / requireChecklistTemplate
getChecklistTemplateWithItems(db, id): { template, items } | null; listChecklistTemplateItems(db, templateId)
createChecklistTemplate(db, { shipId, kind, frequency, title, presetKey?, items?: [{ section?, text, linkedTypeKey? }] })
updateChecklistTemplate(db, id, { kind?, frequency?, title?, position? })
deleteChecklistTemplate(db, id)                        // lines + its draft go; records stay (templateId → null, snapshot kept)
reorderChecklistTemplates(db, shipId, orderedIds)
addChecklistTemplateItem(db, { templateId, text, section?, linkedTypeKey?, position? })   // inserts, renumbers
updateChecklistTemplateItem(db, id, { text?, section?, linkedTypeKey? })                 // '' section = none
deleteChecklistTemplateItem(db, id) (renumbers); moveChecklistTemplateItem(db, id, toIndex)
reorderChecklistTemplateItems(db, templateId, orderedIds)
ensureDefaultChecklistTemplates(db, shipId, { t? })    // first use: creates the 4 defaults only when the ship has none
loadDefaultChecklistTemplates(db, shipId, { t?, keys?, resetExisting? }): { created, reset, skipped }
    // "Load defaults": adds missing defaults (by presetKey); resetExisting puts default title + lines back
listChecklistTemplatesWithLastRecord(db, shipId): [{ template, lastRecord }]
// drafts (resume a started, unsaved run; craft rule E4)
saveChecklistDraft(db, draft: ChecklistDraft); loadChecklistDraft(db, templateId); clearChecklistDraft; listChecklistDrafts(db, shipId)
checklistDraftKey(templateId) // 'checklist.<id>' → app_setting row 'draft.checklist.<id>' (travels in backups)

// records
completeChecklistRecord(db, { templateId, performedDate, performedTime?, zoneOffsetMinutes?, performedBy, notes?,
                              items: [{ templateItemId?, text?, result, note?, lsaItemId?, defectDescription? }] })
    : Promise<{ record, items, defects }>
    // ONE transaction: record + lines (text/section snapshotted from the template line) + one open defect
    // per 'defect' result (description = defectDescription, else note, else line text; opened = performedDate)
    // + clears the template's draft. A templateItemId must belong to the template and be answered once;
    // lsaItemId must be on the same ship; equipment/defect text only with 'defect'.
runChecklist(db, templateId, { performedBy, performedDate?, performedTime?, notes?, exceptions?: [{ templateItemId, result: 'defect'|'na', note?, lsaItemId?, defectDescription? }] }, { now? })
    // "Run the weekly check" in ONE CALL (craft rules E15, F20): every line OK except the exceptions,
    // dated today in ship time (time = now in ship time) unless given.
listChecklistRecords(db, shipId, { templateId?, from?, to?, limit? })   // newest first
getChecklistRecord / requireChecklistRecord(db, id): { record, items, defects }
getLastChecklistRecord(db, templateId)
updateChecklistRecord(db, id, { performedBy?, notes?, performedDate?, performedTime? })   // header only
deleteChecklistRecord(db, id): { deleted, attachmentIds }   // defects stay, unlinked. Use deleteChecklistRecordAndFiles.
```

### 2.4 `defectsRepo` (`defects.ts`)
```ts
listDefects(db, shipId, { status?: 'open' | 'closed' | 'all', lsaItemId? })   // open first, newest opened first
listDefectsForRecord(db, recordId); countOpenDefects(db, shipId); getDefect / requireDefect
createDefect(db, { shipId, lsaItemId?, checklistRecordItemId?, openedDate, description })   // links must be on the same ship
updateDefect(db, id, patch)                            // closedDate ≥ openedDate
closeDefect(db, id, { closedDate, closingNote })       // already closed → AppError('conflict'); note required
reopenDefect(db, id)
deleteDefect(db, id): { deleted, attachmentIds }
```

### 2.5 `shipCertificatesRepo` (`shipCertificates.ts`)
```ts
listShipCertificates(db, shipId)                       // soonest expiry first, "No expiry"/undated last
countShipCertificates; getShipCertificate / requireShipCertificate
createShipCertificate(db, input)   // preset defaults: surveyMode, intermediateYear (2), noExpiry; unknown preset / noExpiry+date → ValidationError
updateShipCertificate(db, id, patch)   // noExpiry ↔ expiryDate clear each other; intermediateYear kept only with 'annual_intermediate'
setSurveyWindowOverride(db, id, index 1–10, { anniversary?, opens?, closes?, doneDate? } | null)
markSurveyWindowDone(db, id, index, doneDate | null)   // the window reads "Done"
listShipCertificateScans(db, id); deleteShipCertificate(db, id): { deleted, attachmentIds }
parseWindowOverrides(json)                             // tolerant reader (damaged JSON → {})
// Form: shipCertificateFormSchema (name, expiry unless "No expiry", issue ≤ expiry, intermediate 2|3 when needed)
```

### 2.6 Changed Phase 1/2 functions
- `deleteShip` also removes the attachment rows of the ship's register (`deleteShipAndFiles` removes files too).
- `createShip` / `updateShip` / `findShipByImo` accept an IMO pasted as "IMO 9074729" / "imo:9074729" and
  store the seven digits (Postel, F18). Other text is stored trimmed, as before.
- `markRecentWrite` is now exported from `@/data/attachments/service` (used by the ship file helpers).

## 3. Presets (`@/domain/shipPresets`)

```ts
VERIFY_NOTE_KEY = 'shipregister:verifyNote'            // "Verify against your ship's PMS, flag and manufacturer"
LSA_PRESETS: LsaPreset[]   // { key, category, group, labelKey, countByLocation, dues: PresetDue[] }  (picker order)
PresetDue = { kind, mode, intervalMonths, verify: true }
getLsaPreset(key), isLsaPresetKey(key), lsaPresetsByCategory(c), lsaCategoryLabelKey(c), lsaGroupLabelKey(g), lsaTypeLabel(item, t)
LSA_DUE_KIND_INFO / getDueKindInfo(kind) → { key, labelKey, expires, defaultMode }; dueKindExpires(kind); dueLabel(due, t)
SHIP_CERTIFICATE_PRESETS: { key, labelKey, surveyMode, intermediateYear, noExpiry, verify: true }[]
getShipCertificatePreset(key), isShipCertificatePresetKey(key), shipCertificateLabel(cert, t)
```

LSA/FFA keys and default dues (every one `verify: true`; ⓔ = fixed expiry date, entered by the user):

| Key | Cat. | Defaults |
|---|---|---|
| `liferaft` | LSA | service 12 m, HRU expiry 24 m |
| `lifeboat`, `rescue_boat` | LSA | service 12 m |
| `davit_falls` | LSA | end-for-end 30 m, renewal 60 m, release gear test 60 m |
| `epirb` | LSA | battery expiry ⓔ, HRU expiry 24 m, annual test 12 m, shore maintenance 60 m |
| `sart` | LSA | battery expiry ⓔ |
| `rocket_parachute_flare`, `hand_flare`, `buoyant_smoke_signal`, `line_throwing_appliance` | LSA | expiry ⓔ |
| `lifejacket`, `immersion_suit`, `tpa`, `lifebuoy` | LSA | none; counted by location |
| `lifebuoy_light` | LSA | battery expiry ⓔ; counted |
| `lifebuoy_smoke_signal` | LSA | expiry ⓔ; counted |
| `portable_extinguisher` | FFA | annual inspection 12 m, hydrostatic test ⓔ |
| `scba_cylinder`, `eebd` | FFA | hydrostatic test ⓔ |
| `fixed_co2`, `fixed_other` | FFA | service 12 m |
| `firemans_outfit`, `intl_shore_connection` | FFA | none |
| `fire_hose`, `nozzle` | FFA | none; counted |

Due kinds (`LSA_DUE_KINDS`, stable): `service`, `annual_inspection`, `annual_test`,
`shore_maintenance`, `hru_expiry`, `battery_expiry`, `expiry`, `hydrostatic_test`, `end_for_end`,
`renewal`, `release_gear_test`, `custom` (with `customLabel`). Only `expiry`, `hru_expiry`,
`battery_expiry` read **Expired** when past; all others read **Overdue**.

Ship certificate keys (owner's list first): `safety_construction`, `safety_equipment`,
`safety_radio`, `load_line`, `iopp`, `ispp`, `iapp`, `ism_smc`, `ism_doc_copy`, `issc`, `mlc`,
`tonnage`*, `registry`, `safe_manning`*, then `iee`*, `bwm`, `afs`*, `class_hull_machinery`,
`sanitation`, `clc_insurance`, `bunker_insurance`, `wreck_removal_insurance`,
`document_of_compliance_dg` (* = "No expiry" by default). Default survey mode 'annual_intermediate'
(intermediate year 2) for safety_construction, iopp, iapp, bwm, class; 'annual' for
safety_equipment, safety_radio, load_line; 'none' for the rest.

i18n: one namespace `shipregister` (`src/i18n/locales/en/shipregister.json`, found by the glob;
no Filipino file yet, so English is the fallback). Keys: `lsaTypes.*`, `certTypes.*`, `dueKinds.*`,
`dueModes.*`, `intervalMonths` (plural), `dueStatus.*`, `dueReason.*`, `overrides.*`,
`categories.*`, `categoryShort.*`, `groups.*`, `certStatus.*`, `surveyModes.*`, `surveyWindow.*`,
`surveyStatus.*`, `checklists.{frequency,results,status,sections,templates,progress,draftSaved}`,
`dashboard.*`, `notifications.*`, `notificationKinds.*`, `reports.*`, `verifyNote`,
`verifyNoteChecklist`, `verifyNoteSurvey`. Screen text belongs in your feature's own JSON file.

## 4. Default checklists (`@/domain/checklistTemplates`)

```ts
DEFAULT_CHECKLIST_TEMPLATES   // [lsa_weekly (10 lines), lsa_monthly (13), ffa_weekly (10), ffa_monthly (12)]
// { key, kind, frequency, titleKey, title, verify: true, items: [{ textKey, text, sectionKey, section, linkedTypeKey }] }
CHECKLIST_VERIFY_NOTE_KEY = 'shipregister:verifyNoteChecklist'   // "Verify against your ship's SMS and PMS"
getDefaultChecklistTemplate(key), isDefaultChecklistKey(key), localizedDefault(key, english, t?)
```
Lines are written fresh in plain language (nothing copied from SOLAS, the LSA/FSS Codes, makers'
manuals or SMS text), split into 3–4 sections each (F16). They are created per ship on first use or by
"Load defaults", in the user's language when `t` is passed (English otherwise), and are ordinary rows
afterwards. Show the verify note on every template whose `presetKey` is set (or on all of them).

## 5. Due and survey engine (`@/domain/shipDue`, pure)

All dates ship-time `Ymd`: `today = todayYmd(settings.time.zoneOffsetMinutes)` (`@/lib/dates`).
`alerts` = the `alerts` setting.
```ts
nextDueDate(due): { date, source: 'override'|'interval'|'expiry'|null, invalid }
dueStatus(due, today, alerts): DueStatus
//  { status: 'expired'|'overdue'|'due_soon'|'ok'|'no_date', kind: StatusKind, reason: 'no_date'|'invalid_date'|'expired'|'overdue'|'due_today'|'alert_window'|'ok',
//    nextDue, source, daysLeft (neg. past), windowMonths, nextAlertDate, expires }
dueStatusKind(status), dueStatusRank(status)   // expired/overdue 0, due_soon 1, no_date 2, ok 3
dueAlertDates(due, alerts), alertDatesFor(date, alerts)
itemStatus(item, dues, today, alerts): { status, kind, worst: { due, status } | null, dues (worst first), override, flag, nextDue, daysLeft }
markDone(due, date, { newExpiryDate?, today? }): { patch, log }
shipCertificateStatus(cert, today, alerts)     // = personal certificateStatus (valid/expiring_soon/expired/no_expiry), no 6-month rule
shipCertificateAlertDates(cert, alerts)
validityYears(cert)                            // round(issue→expiry / 365.25), 5 without issue date, null without expiry
surveyWindows(cert, today): SurveyWindow[]     // { index, anniversary, opens, closes, intermediate, status: 'upcoming'|'open'|'missed'|'done', doneDate, daysToOpen, daysToClose, overridden }
attentionWindows(windows)                      // open + next upcoming + latest missed (if nothing later done)
surveyOpeningDates(cert, today)
checklistDue(template, lastRecord, today): { status: 'never_done'|'overdue'|'due_soon'|'ok', kind, nextDue, daysLeft, lastDate }
nextChecklistDate(frequency, last); CHECKLIST_DUE_SOON_DAYS = { weekly: 1, monthly: 3 }
expiringWithin({ items, certificates, checklists }, today, days, alerts, { includeOverdue = true, includeFlagged = true, sources? }): ExpiringEntry[]
quantityByType(items): TypeTotal[]             // totals by type across locations
```
Rules:
- Next due = override, else last done + interval months (calendar months clamped: 31 Jan + 1 m = 28/29 Feb;
  29 Feb + 12 m = 28 Feb), else the fixed date. Interval mode ignores `expiryDate`; expiry mode ignores
  `lastDoneDate`/`intervalMonths`.
- Past the date: Expired (expiry kinds) / Overdue (services, tests) from the day after; the date itself is
  Due soon (`due_today`, daysLeft 0); Due soon from the first day of the widest alert window; else OK.
  No usable date → No date (neutral). Broken stored dates → No date with reason `invalid_date`.
- Item status = worst due (ties: earliest). **The override is not folded in**: `flag` carries
  'out_of_service' / 'landed_for_service'; show it as its own neutral tag beside the status.
- Survey windows: N = validity years; windows at years 1 … N−1; anniversary = expiry − (N−k) years
  (same day and month, clamped); window = anniversary ± 3 months (clamped: 30 Nov + 3 m = 28/29 Feb);
  opens and closes days are inside. Intermediate = window `intermediateYear` with 'annual_intermediate'.
  Overrides per window replace anniversary / opens / closes; `doneDate` → 'done'. Show
  `shipregister:verifyNoteSurvey` with the windows.
- Checklists: weekly +7 days, monthly +1 calendar month after the latest record; never done = due today.

## 6. Running a checklist (`@/domain/checklistRun`, pure)
```ts
blankAnswers(lines); allOkAnswers(lines, existing?)    // "All OK" in one tap; keeps defects / N/A already marked (E15)
setAnswer(answers, index, change)                      // a non-defect result drops lsaItemId/defectDescription
checklistProgress(answers): { done, total, ok, defect, na, complete, fraction }   // "7 of 12 checked" (E10): t('shipregister:checklists.progress', { done, total })
groupBySection(lines): [{ section, lines: [{ index, line }] }]   // headings for long lists (F16)
answersToRecordItems(answers)                          // → completeChecklistRecord items; throws while a line is unanswered
ChecklistDraft = { templateId, performedDate?, performedTime?, performedBy?, notes?, answers, startedAt }
```
Typical flow: open → `loadChecklistDraft` (resume) or `allOkAnswers` → edit with `setAnswer`, autosave
with `saveChecklistDraft` → Save with `completeChecklistRecord(…, items: answersToRecordItems(answers))`
(or `completeChecklistRecordWithPhotos`). Quick path from Home: `runChecklist(db, id, { performedBy })`.

## 7. Files (`@/data/attachments`, `shipFiles.ts`)
```ts
saveShipAttachment(db, store, { ownerTable, ownerId, kind, bytes, fileName, mime })   // owner must exist
setLsaItemPhoto(db, store, itemId, file)               // replaces the previous photo
saveShipCertificateScan(db, store, { certificateId, kind: 'front'|'back'|'pdf', bytes, fileName, mime })
completeChecklistRecordWithPhotos(db, store, input, [{ index, bytes, fileName, mime }])
    // files first, then ONE transaction (record + lines + defects + photo rows); on failure files are removed
deleteLsaItemAndFiles / deleteShipCertificateAndFiles / deleteChecklistRecordAndFiles / deleteDefectAndFiles / deleteShipAndFiles
    : { deleted, attachmentIds, failedFiles }
```
Prepare images with `prepareScan` first. Stored names are generic (`photo.jpg`), never the picked name.

## 8. Dashboard provider (`@/data/ship/dashboardProvider`)
```ts
shipProvider: DashboardItemsProvider                   // current ship (current contract), i18next titles
createShipProvider({ shipId?: string | null | (db) => Promise<string|null>, showChecklists?, t? })
shipDashboardBuckets(register, { today, windowMonths }, showChecklists, t)   // pure
ShipDashboardItem extends DashboardItem { source: 'other'; shipSource: 'equipment'|'ship_certificate'|'survey_window'|'checklist'; status }
SURVEY_OPENING_SOON_DAYS = 30; expiringEntryHref(entry)
```
- overdue: equipment expired/overdue, expired ship certificates, latest missed survey window, overdue checklists.
- expiringSoon: equipment due soon, ship certificates expiring, open windows (daysLeft = days to close),
  windows opening within 30 days (daysLeft = days to open), checklists due soon / never done (0).
- tracked: items + ship certificates + checklist templates of the current ship.
- Items flagged out of service / landed are left out. Checklists follow `checklists.showOnHome`.
- Not Me-locked. Ids are prefixed (`lsa-due:`, `ship-cert:`, `survey:<cert>:<n>`, `checklist:`).
- hrefs: `/ship/equipment/<itemId>`, `/ship/certificates/<id>`, `/ship/checklists/<templateId>`
  (`shipEquipmentHref`, `shipCertificateHref`, `shipChecklistHref` in `@/data/ship/register`).
- Titles: "Liferaft (Boat deck, port): Service", "Safety Equipment: annual survey window", template title.
- Not wired. Home: `combineProviders(certificatesProvider, shipProvider)`, and switch icons on `shipSource`
  (the kit's `source` union has no ship value; extending it is a features change).

Also in `@/data/ship/register`: `getCurrentShipId(db)`, `getCurrentShip(db)`,
`loadShipRegister(db, shipId)` / `loadCurrentShipRegister(db)` → `{ ship, items, certificates, checklists, defects }`.

## 9. Alerts (`@/data/platform/shipAlerts` + the shared pass)
- Planned by `planShipAlerts(register, settings, now, text, t, limit?)` (pure) and scheduled by the
  **same serialised pass** as certificate alerts: `rescheduleCertificateAlerts(db)` (alias
  `rescheduleAllAlerts`). Ship ids: `SHIP_ALERT_ID_MIN` 2 000 000 000 – `SHIP_ALERT_ID_MAX` 2 147 483 647
  (`shipAlertId(key, date)`, `isShipAlertId`), apart from certificates (100 000 000 – 1 999 999 999) and
  the backup reminder (7001). Unique within a plan; the combined plan is capped at 200, soonest first.
- Equipment dues and ship certificates: the `alerts` windows + the day itself, at
  `certificates.notifyHour` ship time. Survey windows: on the opening date. Current ship only; items
  flagged out of service / landed raise none; done windows raise none.
- Switches: `shipAlerts.equipment`, `.certificates`, `.surveyWindows` (all on by default).
- Text: "Liferaft service due in 1 month", "EPIRB battery expires in 1 month", "Hand flare expires
  today", "Safety Equipment expires in 6 months", "Safety Equipment survey window opens today". Never a
  serial number, location, certificate number or a person.
- `extra = { kind: 'ship-alert', shipHref }`; `notificationTapPath` (`src/app/boot.ts`) opens
  `shipHref` when it matches `/ship/(equipment|certificates|checklists)/<id>`.
- `shipAlerts` is in `ALERT_SETTING_KEYS`, so `SettingsProvider` re-plans on change. **UI: call
  `requestAlertsReschedule(db)` (`@/data/platform/alertsRescheduler`) after saving any equipment, due,
  "Mark done", ship certificate or window override, and after the current contract changes ship.**

## 10. Reports (`@/data/ship/reports`, pure, lazy)
```ts
const r = await import('@/data/ship/reports')
ReportContext = { t, today, formatDate: (ymd) => string, ship: { name, imo }, maskNumbers?: boolean, now? }
expiringRows(register, days, alerts, ctx): ExpiringRow[]        // on-screen list; EXPIRING_DAY_CHOICES = [30, 60, 90, 180]
generateExpiringPdf(rows, days, ctx) / generateExpiringCsv(rows, days, ctx)
generateRegisterPdf(items, alerts, ctx)    // A4 landscape; LSA then FFA, by location; status and in-service as words; totals by type
generateRegisterCsv(items, alerts, ctx)    // one row per tracked date (ISO dates)
generateCertificatesPdf(certs, alerts, ctx) / generateCertificatesCsv   // with survey windows
generateChecklistRecordsPdf(records: ChecklistRecordWithItems[], ctx, items?)   // one record per page; sections, results, notes, defects
→ { bytes, pageCount, fileName, mime }      // file names: 'LSA-FFA-register_2026-12-13.pdf', no ship name or number
```
Every PDF: title, "MV Example Carrier, IMO 9074729", "Generated on 13 Dec 2026"; footer "Generated by
Seafarer Assistant on 13 Dec 2026" and "Page n of m". Save/share with `saveExportFile` /
`shareExportFile` (`@/data/platform/files`). `CO₂` prints as `CO2` (font coverage).

**Masking choice:** `maskNumbers` defaults to **false** for ship reports. Serial numbers and ship
certificate numbers are not personal data, and the reader (PSC, class, the company) needs them in
full. The option is there (`•••• 1234`) if the owner wants it on (see §14).

## 11. Settings (`@/domain/settings`; included in backups)
| Key | Value | Default |
|---|---|---|
| `shipAlerts` | `{ equipment: boolean, certificates: boolean, surveyWindows: boolean }` | all `true` |
| `checklists` | `{ showOnHome: boolean }` | `{ showOnHome: true }` |

## 12. Demo seed (`?seed=demo`, `src/app/seedShip.ts`)
On MV Example Carrier, relative to today T (all fictional; serials and numbers say DEMO):
- 29 LSA/FFA items over 14 locations: port liferaft service **overdue** (last T − 13 m), hand flares in
  the port lifeboat **expired** (T − 10 d), EPIRB battery **due soon** (T + 40 d), port falls end-for-end
  **due soon** (T + 3 m), galley extinguisher **out of service**, counted items with **no date**, the rest
  OK. One "Mark done" history entry (starboard liferaft).
- The four default checklists: LSA weekly records at T − 14 (all OK) and T − 7 (**2 defects**: a
  lifebuoy light, closed T − 5; the port liferaft painter, **still open**, with a photo); LSA monthly
  T − 20 (one N/A); FFA weekly T − 9 (**overdue**); FFA monthly T − 25.
- 13 ship certificates: ISM SMC **expiring in 45 days**; Safety Equipment's **annual window open now**
  (window 1 done); Tonnage and Minimum Safe Manning with no expiry; past windows marked done.
- "SAMPLE" placeholder PNGs: port liferaft and EPIRB photos, the painter defect line, the Safety Equipment scan.
`?seed=fresh` adds none of this.

## 13. Gotchas
- Inside `db.transaction(fn)` use only `tx` (every repository accepts it). Never call a `*AndFiles` or
  photo helper inside a transaction: they write files and open their own transaction.
- `createLsaItem` returns `{ item, dues }`, not an item. `deleteLsaItem` & co. return `{ deleted, attachmentIds }`.
- Status is never stored. Compute it per render with today's ship date.
- An override changes neither the status nor the dues: show the `flag` tag separately. Overridden
  items are left out of Home and alerts but stay in reports (with an "In service" column).
- `overrideNextDue` is cleared by "Mark done".
- Changing an item's type does not add or remove dues.
- Defects survive deletion of their equipment or record (links become null): show "Equipment removed".
- Records keep snapshots; deleting a template leaves `record.templateId` null.
- `ensureDefaultChecklistTemplates` recreates defaults on a ship whose user deleted every template;
  use `loadDefaultChecklistTemplates` for an explicit "Load defaults" button.
- Drafts live in `app_setting` (`draft.checklist.<templateId>`), so they travel in backups and are
  not ship-scoped by key; `listChecklistDrafts(db, shipId)` filters by the ship's templates.
- `DashboardItem.source` is 'other' for ship items; use `shipSource`.
- Text rules for anything you add: full sentences, sentence case, verb + object on buttons, no " · ",
  no "quiet"/"real" (craft rules C8, C14, D2, D8, D16, D18).

## 14. For the lead and the owner
Deviations from the brief:
1. `checklist_template_item` has `linked_type_key` (an LSA/FFA preset key) for "optional linked item
   category": the template's own kind already gives lsa/ffa, so the useful link is the equipment type.
2. Every table carries `ship_id`, and child tables also use composite FKs so ship ids cannot disagree.
3. Survey windows record when a survey was done (`doneDate` in the overrides), so past windows read
   "Done" instead of "Missed". The brief only asks for open/upcoming/missed.
4. `section` on template and record lines (craft rule F16), drafts, `runChecklist`,
   `updateServiceLogEntry`, `findLsaItemsBySerial` and the IMO prefix (craft rules) are additions.
5. "Ship equipment" and "Ship certificates" switches from the brief, plus a third for survey windows,
   as the lead's task asked.

Open questions for the owner:
1. **Due-soon window for equipment.** The brief says the same windows as documents ([6, 3, 1] months).
   For a 12-month service that is "Due soon" for half the year. Option: cap the window below the
   interval (e.g. 1 month for intervals ≤ 12 months).
2. **Item status order.** "No date" ranks between "Due soon" and "OK", so an item with a missing date
   reads "No date" rather than "OK". Confirm.
3. **Intermediate default.** Presets default the intermediate survey to the 2nd annual window; the user
   marks 3 where needed.
4. **Validity without an issue date** is taken as 5 years for survey windows.
5. **Checklist "due soon"**: weekly from 1 day before, monthly from 3 days before. Never-done checklists
   show as due today.
6. **Survey windows on Home** from 30 days before opening; the alert fires on the opening day only.
7. **Out-of-service and landed items** raise no alerts and are left off Home. Confirm.
8. **HRU expiry** is modelled as 24 months from fitting (interval), per the brief; units with a printed
   date can switch the due to a fixed date.
9. **Survey arrangements** for SMC, ISSC and MLC are 'none' (their intermediate verification falls
   between the 2nd and 3rd anniversaries and is not a ±3-month window). The user can change it.
10. **Masking** of serials and ship certificate numbers in ship reports is off by default (§10).
11. **Filipino** text for `shipregister` is not written yet (English fallback).
12. The Licences screen needs no change (no new dependencies).
