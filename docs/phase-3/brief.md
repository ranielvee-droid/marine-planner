> **Removed on 14 Dec 2026 by owner decision.** The owner removed every Phase 3 ship feature (LSA/FFA
> register, inspection checklists, defects, ship certificates and ship reports); see
> `docs/scope-change-2026-12-14.md`. Migration 4 (`src/data/db/migrations/004_remove_ship_register.ts`)
> drops the tables listed here. This document is kept for history only: nothing in it is built.

# Phase 3 brief: Ship (LSA/FFA register and ship certificates)

Owner's plan, phase 3: "Ship: LSA/FFA register and ship certificates: expiry engine, inspection checklists,
reports and exports." The owner's sections 6.2 and 6.3 follow word for word. Phases 1 and 2 are done. Read
`docs/architecture.md`, `docs/phase-2/data-contract.md`, `docs/phase-2/polish-plan.md` (binding UI grammar),
`DESIGN.md` and `PRODUCT.md` before writing code.

## 6.2 Ship: LSA/FFA register (the 3rd Mate's main responsibility), owner's words
- An item register: location, quantity, serial number, manufacture date, last service, next due date, status, photo.
- Default intervals are editable and marked **"verify against ship's PMS / flag / manufacturer"**:
  - **Liferafts:** annual service. **HRU:** expiry date (usually 2 years for disposable units).
  - **EPIRB:** battery expiry, HRU expiry, annual test, 5-yearly shore-based maintenance. **SART:** battery expiry.
  - **Pyrotechnics:** rocket parachute flares, hand flares, smoke signals and line-throwing appliance, with expiry dates.
  - **Lifejackets, immersion suits, TPAs, lifebuoys** (with lights and smoke signals): counts by location.
  - **Lifeboat and rescue boat falls:** turn end-for-end every 30 months and renew every 5 years. Track the 5-yearly on-load release gear examination and test.
  - **Fire extinguishers:** annual inspection and hydrostatic test date. **SCBA/EEBD cylinders:** hydrostatic test date. **Fixed CO₂ and other systems:** service dates. **Fireman's outfits, fire hoses, nozzles, international shore connection.**
- Weekly and monthly inspection checklists that produce dated records with defects noted.
- Reports: "expiring in the next N days", and a full register export (PDF or CSV).

## 6.3 Ship: certificates, owner's words
- Fields: name, number, issuing authority, issue date, expiry date, annual/intermediate survey window, and an attachment.
- Preset list (editable): SOLAS Safety Construction, Safety Equipment, Safety Radio, Load Line, IOPP, ISPP, IAPP, ISM SMC, DOC copy, ISSC, MLC, Tonnage, Registry, Minimum Safe Manning, and more.
- Alerts when a certificate is about to expire or a survey window opens.

## Binding rules
- **Ship records belong to a ship** (`ship_id`), never to the person. A new contract on another ship shows that ship's register; old ships keep theirs.
- **Safety equipment.** Every default interval and every default checklist item carries the visible note "Verify against your ship's PMS, flag and manufacturer". Nothing is presented as authoritative.
- **Original wording only.** Checklist items are written fresh in plain language. Nothing is copied from SOLAS, LSA Code, FSS Code, manufacturers' manuals or company SMS text.
- **Never hard-code the owner's ship.** The demo seed uses fictional data only.
- **Offline, privacy and licences:** as in Phases 1 and 2. No INTERNET permission, no new network code. New dependencies must be MIT, Apache-2.0 or BSD.
- **UI grammar:** `docs/phase-2/polish-plan.md` and DESIGN.md:
  - Status is icon + word.
  - Tags are neutral.
  - Open, add and delete each follow the one grammar in polish-plan.md.
  - PageContainer.
  - Mono only for figures.
  - Dates as "02 Jan 2027".
  - Night red has no exceptions.
  - Tablet uses list beside detail.

## Lead's interpretations (flag them in the summary; the owner may change them)
1. **Item model.**
   - Each LSA/FFA item has: a category and preset type, a location, a quantity, and a serial number.
   - Dates: manufacture date, last service, and **one or more tracked dates ("due items")**. Examples: an EPIRB has battery expiry, HRU expiry, annual test and 5-yearly shore maintenance. Falls have end-for-end, renewal and the 5-yearly release-gear test.
   - Each due item is either:
     - an **interval** (last done + interval → next due), or
     - a fixed **expiry date**.
   - The item's status is its worst due item.
   - Status words follow the document register: Expired/Overdue, Due soon, OK, No date. "Overdue" fits equipment services better than "Expired", but pyrotechnics, HRUs and batteries use "Expired".
2. **Counts by location** (lifejackets, immersion suits, TPAs, lifebuoys): one item per location, with a quantity. The register can total quantities by type across locations.
3. **Checklists.**
   - Default weekly and monthly templates for LSA and for FFA, editable per ship (add, remove and reorder items).
   - Running one creates a dated record:
     - date and time in ship time
     - who did it (the person's name)
     - each item OK / Defect / N/A, with a note
     - an optional photo per defect
   - A defect creates an open **defect entry**, linked to the item when one is chosen, which stays open until closed with a date and a note.
   - The next due date of each checklist (weekly: 7 days, monthly: 1 month after the last record) shows on Home.
4. **Survey windows (ship certificates).**
   - The annual window is the anniversary date (same day and month as expiry) ±3 months for each year of validity.
   - The intermediate survey is one of the 2nd or 3rd annual windows, and the user marks which.
   - Windows are computed, and can be overridden per certificate.
   - "Window opens" alerts fire on the opening date.
   - The windows carry the "verify" note.
5. **Alerts.** The same alert windows and scheduler rules as personal documents: 09:00 ship time, no numbers in the text, serialised reschedules. The rules apply to equipment due items, ship certificates and survey windows. Settings get separate on/off switches for "Ship equipment" and "Ship certificates".
6. **Home.** Overdue and Expiring soon now include equipment, ship certificates and due checklists, with their own icons. The documents-only words stay for documents.
7. **Reports.**
   - "Expiring in the next N days": N is selectable (30/60/90/180, or custom). It covers equipment, ship certificates and checklists. Output on screen, as PDF and as CSV.
   - Full register export: PDF (A4 landscape) and CSV.
   - Checklist records export as PDF, one record per page, with defects.
8. **Tablet-only rich motion** (owner, 13 Dec 2026): micro-interactions run only on devices whose shorter screen side is ≥ 600 dp. Phones keep the current quiet motion. See `docs/phase-3/motion.md`.

## Lead decisions after the data foundation (13–14 Dec 2026)

9. **Equipment "due soon" window.** The personal-document windows of 6, 3 and 1 months would make a 12-month service read "Due soon" for half the year. Ship equipment and ship certificates get their own rule instead:
   - Services with an interval of 12 months or less: "Due soon" from 1 month before.
   - Longer intervals, and fixed expiry dates (pyrotechnics, batteries, HRUs, certificates): from 3 months before, which leaves time to order or arrange a survey.
   - Notifications go out at those dates and on the day.
   - The user can edit the rule in Settings › Alerts, under "Ship equipment and certificates".
   - Implemented in the Phase 3 UI batch (src/domain/shipDue.ts and settings).
10. **Accepted as proposed by the data agent:**
   - The intermediate survey defaults to the 2nd annual window; the user can change it.
   - A missing issue date assumes 5-year validity.
   - SMC, ISSC and MLC have no automatic windows.
   - The HRU is set at 24 months from fitting.
   - Checklists are "due soon" 1 day before (weekly) and 3 days before (monthly).
   - Survey windows show on Home from 30 days before they open.
   - Out-of-service and landed items are left off Home and raise no alerts, but stay in the reports.
   - Ship report masking is off by default, because serials are not personal.
