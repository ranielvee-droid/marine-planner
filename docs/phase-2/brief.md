# Phase 2 brief: Me (certificates and personal profile)

Owner's plan, phase 2: "full document register with scans, expiry alerts, 'documents for next contract',
exports, CV PDF, sea service, contract tracker." The full text is section 6.1 of the owner's plan,
reproduced below. Phase 1 is done and approved; read `docs/phase-1-summary.md` (including "Owner
decisions"), `docs/architecture.md`, `DESIGN.md`, `PRODUCT.md` and the integration notes in
`docs/integration-notes/` before writing code.

## 6.1 Me: personal profile and certificates (owner's words)

**a) Personal profile**
- Full name, rank, date and place of birth, nationality, sex, height and weight, blood type, photo
- Address, mobile number, email
- Next of kin: name, relationship, address, contact numbers
- Manning agency and principal/company: names, addresses, contact persons
- Crew ID / employee number
- Coverall, boilersuit and shoe sizes
- Bank / allotment details (masked to the last 4 digits until tapped to reveal)
- Export a one-page seafarer's CV (PDF) built from the profile, the certificates and the sea service

**b) Certificate and document register.** Each record has:

| Field | Notes |
|---|---|
| Document type | Preset list or custom |
| Document / certificate number (ID no.) | Required |
| Full official title | As printed |
| Issuing authority | e.g. MARINA, DFA, flag administration, training centre |
| Place of issue | City / country |
| Training centre / school | For course certificates |
| Course dates | Start and end date |
| Date of issue | Required |
| Expiry date | Required, or "No expiry" |
| Revalidation / refresher due | Where it applies |
| Grade / capacity / limitations | e.g. OIC-NW, STCW regulation II/1 |
| Status | Valid / expiring soon / expired / in renewal / submitted to agency |
| Where the original is kept | With me / agency / home |
| Scans | Front and back, plus PDF; full-screen viewer |
| Notes | Free text |
| Renewal history | Old versions kept when a document is renewed |

Preset types (all editable):
- Identity and travel: passport, SIRB, SID, US C1/D visa, Schengen and other visas, national ID, flag seaman's book
- Competency: COC, COE / flag endorsements, GMDSS GOC, ECDIS (generic and type-specific)
- STCW courses: BT, PSCRB, AFF, MEFA/MECA, SSO, SDSD, RADAR/ARPA, BRM/BTM, ERM and custom
- Medical: PEME / medical certificate, yellow fever and other vaccinations, drug and alcohol test
- Company: company training, familiarisation certificates, contracts

Features:
- Expiry alerts at 6 months, 3 months, 1 month and on the day (configurable: `alerts` setting).
  Passports and visas follow the common 6-month validity rule.
- A "Documents for next contract" check that flags anything expiring before the planned contract end.
- Search, plus filters by type and status.
- Export the register as a PDF table for the agency, and as CSV.

**c) Sea service record:** vessel, type, GRT/kW, rank, sign-on and sign-off dates, with totals by rank
and the time remaining toward 2nd Officer (target editable).

**d) Contract tracker:** sign-on date, contract length, days on board, a countdown to sign-off, and a
home-leave planner.

Tablet layout (owner): "Certificates. Phone: list → details and scan. Tablet: the list beside the
details with a scan preview, so I can edit while looking at the document."
Security (owner): the Me section has its own optional lock (built in Phase 1) and covers ID numbers and
scans. Photos and scans are compressed to save storage.

## Owner decisions that bind Phase 2

- Automatic backups stay unencrypted and include scans; the existing on-screen notice stays.
- Sea-service target toward 2nd Officer has **no default**: empty until the owner enters months.
- Licences: OFL fonts and ISC/0BSD/Zlib libraries approved; **pdf-lib (MIT)** approved for PDFs.
  Any other new dependency must be MIT, Apache-2.0 or BSD; list it in the About/licences screen.
- 100% offline. No network code. The Android manifest has no INTERNET permission (keep it that way).
- Original content only: preset names are short generic labels, no text copied from IMO/STCW/MARINA
  publications.
- Nothing personal hard-coded. Every fixture, seed and test uses obviously fictional data
  ("Sample Officer", passport "P0000000A", etc.).

## Interpretations made by the lead (flag in the summary, the owner may change them)

1. **6-month validity rule** applies to document categories `identity` where the type is passport,
   or any visa type: the document is shown as "Expiring soon" from 6 months before expiry
   regardless of the general alert windows, and "Documents for next contract" treats it as failing when
   it has under 6 months left at the planned sign-off date.
2. **Status**: valid / expiring soon / expired are computed from dates (never stored). "In renewal" and
   "Submitted to agency" are a stored *workflow flag* shown alongside the computed status. A document
   with "No expiry" is always valid.
3. **Renewal**: "Renew" creates a new record pre-filled from the old one; the old one is kept and
   linked (`superseded_by_id`), hidden from the main list, shown under "Renewal history" of the new one,
   and no longer raises alerts.
4. **Sea service** = Phase 1 ship assignments (current and past) plus manual past entries for service
   before the app was installed. Days are counted inclusive of sign-on and sign-off day (Phase 1 rule).
   Totals by rank; "toward 2nd Officer" counts days in ranks the owner marks as counting (default: ranks
   containing "Third Officer"/"3rd Officer"/"3/O"), against the owner's target in months (30.4375 d).
5. **Home-leave planner**: after the planned sign-off, plan leave days at home and a target date for the
   next joining; shows days of leave remaining and which documents expire before the next joining.
6. **Expiry notifications** are scheduled as local notifications (Capacitor Local Notifications) at
   09:00 ship time on each alert date; rescheduled whenever documents or alert settings change.
   Notification text never contains document numbers.
7. **Bank details** are stored in the database (encrypted at rest only where Phase 1 DB encryption is
   enabled); masking is display-only. They are included in backups (owner decision on backups).
