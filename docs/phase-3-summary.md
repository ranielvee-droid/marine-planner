> **Phase 3 was redone after the scope change.** See `docs/phase-3-calendar-navigation-summary.md`.

> **Removed on 14 Dec 2026 by owner decision.** The ship features described here (LSA/FFA register,
> checklists, defects, ship certificates, ship reports and their alerts) were removed; see
> `docs/scope-change-2026-12-14.md`. The soft-surface UI and the other changes of this round stay. Kept
> for history.

# Phase 3 summary: Ship (LSA/FFA register and ship certificates)

Status: **built and checked. Waiting for your review.** Phase 4 has not started.

Since Phase 2 you also asked for three things, and they are in this round:
1. A professional look across every screen, using Impeccable and UI UX Pro Max.
2. A soft-surface (neumorphism) style.
3. Your lists of animation, design, "AI slop" and UX rules, plus micro-interactions on the tablet only.

## What was built

| Area | What you get |
|---|---|
| Ship tab | Your ship's register comes first. Equipment, checklists, certificates, defects and reports each show their worst status, most urgent first. Particulars and contracts are under "Ship profile". |
| LSA/FFA register | Every item has a location, quantity, serial, photo and tracked dates. An EPIRB, for example, tracks its battery, HRU, annual test and 5-yearly shore maintenance. Default intervals come from your plan, are all editable, and are marked "Verify against your ship's PMS, flag and manufacturer". "Mark done" is one tap, dated today, and kept in an editable service history. "Mark replaced" is for things with a fixed expiry date, such as flares and batteries. "Needs attention" is first; you can filter by status, category, location and type, and search by serial in any format. |
| Checklists | Weekly and monthly LSA and FFA checks, written fresh in plain words and split into sections. You can edit them per ship. "Mark all OK" in one tap, then mark the exceptions. Progress shows as "7 of 12 checked". A run you start is kept as a draft if you stop. A defect needs a note and can take a photo. Records are kept with your name, date and ship time, and export to PDF. |
| Defects | Open defects come first. Each links to its item and to the checklist that found it. You close a defect with a date and a note, and you can reopen it. |
| Ship certificates | Your plan's preset list plus custom certificates, with scans. Survey windows are worked out as anniversary ±3 months, with the intermediate year (2 or 3) marked. "Mark survey done", overrides for each window, and the verify note. |
| Alerts and Home | Equipment, certificates, survey windows and checklists appear on Home with their own icons and words: "Overdue" for services; "Expired" for flares and batteries; "Window opens…"; "Not done yet". Notifications go out at 09:00 ship time and never show serial numbers. |
| Reports | "Expiring in the next 30/60/90/180 days" or any number; the full register; ship certificates; and checklist records. Each comes as PDF or CSV. |
| Soft surface | Day and Dark are one panel lit from the top-left. Anything you can press is raised, with a crisp edge. Fields are inset. Content sits flat, with no "card for everything". Night red stays flat. Text contrast is at least 7:1, and every edge is at least 3:1. |
| Your rules | `docs/design/craft-rules.md` turns your six lists into binding rules. They cover: no dots between words, no arrows on action buttons, left-aligned text, numbers right-aligned in tables, Delete kept away from Save, validation when you leave a field, Enter to submit, buttons that lock while saving, an action on every empty screen, safe defaults, and checking that each rule is applied. |
| Tablet motion | Numbers roll; buttons show "Saving…" then "Saved" with a tick; a wrong PIN shakes slightly; sheets grow from their button; checkboxes draw their tick. There is mouse hover on DeX. All of this is tablet-only: a phone (even in landscape) keeps the current quiet motion. |

## Checks before approval

| Check | Result |
|---|---|
| Impeccable | Critique, audit and polish, then two finish reviews. The last review's fixes were applied; see the verification notes below. |
| UI UX Pro Max | Checklist and measurements (contrast, targets, overflow, keyboard, Night pixels, 150-document stress test). |
| Airplane-mode test (simulated) | 66 screens and 3 exports with the network blocked: **0 outside requests**. The Android app has no internet permission, and the build fails if any library adds it. **The real airplane-mode test on your phone is your step.** |
| Tests | 1,631+ unit tests and 95 end-to-end runs on 5 screen sizes, plus typecheck, lint and a translation check. All pass. |
| Screenshots | 66 screens × 5 sizes × 3 themes = 990 screenshots. Review sheets are in `docs/screenshots/phase3-review/`. |

## Decisions I made (please check)

1. **"Due soon" for ship items:**
   - 1 month before, for services every 12 months or less.
   - 3 months before, for longer intervals, fixed expiry dates and certificates.
   - Both can be edited in Settings › Alerts.
2. **Intermediate survey:** defaults to the 2nd annual window.
3. **Missing issue date:** windows assume a 5-year certificate.
4. **SMC, ISSC and MLC:** no automatic survey windows.
5. **HRU:** 24 months from fitting.
6. **Checklists:** a weekly check is "due soon" 1 day before; a monthly check, 3 days before.
7. **Out-of-service and landed items:** they stay in reports but don't alert or show on Home.
8. **Ship report masking:** off by default, because serials aren't personal.
9. **Tablet-only motion:** "tablet" means a shorter screen side of at least 600 dp, Android's own definition.

## Questions for you

1. Counted items with no dates, such as lifejackets, show no status chip. Is that right?
2. "Mark done" fills "Done by" with your name automatically. Should it be blank instead?
3. Should a checklist defect be linkable to an equipment item? The data already supports it, but the run screen has no picker yet.
4. Photos taken during a checklist run are kept in memory until you save. A reload before saving loses them; the text draft survives. Is that acceptable?
5. On phone, document status chips now sit on the left under the title, so the Add button never covers them. Is that OK?
6. Restore: should there be a second confirm dialog after the preview?
7. Is "Zone Z" OK as the small line under the UTC clock?
8. On phones the wrong-PIN dots no longer shake; tablets only. Is that OK?

Still open from earlier:
- Repository privacy.
- Export masking default (documents).
- Documents expiring during the whole next contract.

## To test on your phone and tablet
1. **Airplane mode:** go through the Ship tab, mark something done, run the weekly check with one defect, then export a report.
2. **Notifications:** check one arrives at 09:00 ship time, and that tapping it opens the item.
3. **Sunlight:** on the bridge wing, check field edges are easy to see. The fallback is a thicker field edge in Day.
4. **Tablet motion:** on the Tab S11 Ultra, check it feels quick, not slow. Your S25 Ultra should feel unchanged.
5. **Night red:** in a dark room, nothing should look grey or white.

## Next: Phase 4
Phase 4 starts after your approval: **gyro error tools** (sun azimuth, amplitude, star and planet azimuth, logs and verification tests). It is the last phase before your next ship (phases 1–4), and accuracy is checked against reference data, with the working steps visible.
