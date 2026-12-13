# Phase 1 summary: Foundation

Status: **built and checked; waiting for your review.** Phase 2 has not started.

## What was built

| Area | What you get |
|---|---|
| Project | React + TypeScript app inside Capacitor 8 for Android. GitHub builds a debug APK on every milestone commit (Actions → "Android build" → artifact `seafarer-assistant-debug-apk`). |
| Data | SQLite on the device through the Capacitor SQLite plugin, with numbered migrations. One person can have many ship assignments; ship records belong to a ship. Nothing personal is built in. |
| Design system | `DESIGN.md`, made with UI UX Pro Max and refined with Impeccable. "Bridge instrument" look: navy, teal accent, green OK / amber due / red overdue, always with an icon and a word. Atkinson Hyperlegible font with a monospace face for every number. Lucide icons. Touch targets of 48 dp or more. |
| Themes | Day, Dark and Night red. A three-way switch is on every screen, so any theme is one tap away. Night red is pure red on black: a pixel scan of all 135 Night screenshots found no green or blue light at all. |
| Adaptive layout | Phone: one panel with bottom tabs (Home · Planner · Navigation · Ship · Me). Tablet: a side menu with two panels. Three panels are ready from 1200 dp wide but no Phase 1 screen needs a third panel yet. |
| Onboarding | 8 steps: welcome → profile → ship (name, IMO with check digit, call sign, MMSI, flag, type) → contract → watch schedule (drawn as a 24-hour strip) → templates → PIN / fingerprint → backup reminder. If the app closes, it resumes on the same step. |
| Home | Phone: stacked cards in your order: today's duties (UTC and ship time, your watches) → overdue → expiring soon → contract countdown → backup. Tablet: one grid with no scrolling. Rest hours is listed under "Coming in an app update". |
| Ship and Me | Ship particulars and contract, saved as you type, plus a sign-off dialog. Me: profile and total sea service, with its own optional lock. |
| Autosave | Every field saves as you type and shows "Saving…" then "Saved". |
| Backup and restore | Daily automatic backup, keeping the last 7. Manual backup with an optional password (AES-256). Restore checks the file first, shows a preview, and takes a safety backup before replacing anything. The app reminds you to copy backups to USB-C. Your PIN is never put in a backup. |
| Lock | Optional PIN and fingerprint for the whole app, plus a separate lock for Me. Auto-lock timer and a cool-down after wrong PINs. |
| Settings | Appearance, language (English; Filipino started), units, time zone, alerts, security, error log (on the device only), and about / licences. |
| Privacy | `docs/privacy.md`. The app has no internet permission at all: it was removed from the Android manifest, and a build check fails if anything adds it back. Android cloud backup is turned off. |

## Checks before approval

| Check | Result |
|---|---|
| Impeccable check | Ran as isolated critique, audit and polish, then a final finish review in two rounds. Scores before polish: design review 26/40, audit 14/20 ("Good"). 61 fixes were applied afterwards. The finish review's last open point is listed under "Known items" below. Full report: `docs/phase-1-verification.md`. |
| UI UX Pro Max checklist | 72/90 before polish. The failed items were fixed in the polish pass. |
| Airplane-mode test (simulated) | Passed. A source scan found no network code. The browser test opened all 27 screens and blocked anything outside the device: **0 outside requests**. The end-to-end tests also assert zero outside requests. **The real airplane-mode test on your phone is your step** (see `docs/android.md`). |
| Automated tests | 949 unit tests, 30 end-to-end runs (a full first run on 5 screen sizes), typecheck, lint, build and a translation key check. All pass. |
| Screenshots | 27 screens × 5 sizes × 3 themes = 405 screenshots. A review set is in `docs/screenshots/phase1-review/`. Regenerate the full set with `npm run screenshots -- --set phase1`. |

## Things you need to know (please read)

1. **Your email is in the repository history, and the repository is public.**
   - Your plan asks for a private repository, but `ranielvee-droid/marine-planner` is public.
   - My first three commits (07162ec, c84c7cf, 230824b) were made with your name and email as the author. That was my mistake. Every later commit uses a neutral "Claude" author.
   - Rewriting the history needs a force-push, and the safety system here blocked it.
   - Options:
     - (a) Make the repository private in GitHub → Settings → General → Danger zone. This is recommended either way.
     - (b) Allow me to rewrite those three commits and force-push.
     - (c) Leave it as it is.
2. **Fonts licence.** The Atkinson Hyperlegible fonts are OFL-1.1, which allows commercial use but is not on your MIT / Apache / BSD list. A few small libraries are ISC, 0BSD or Zlib, which are permissive licences of the same kind. Do you approve them?
3. **Database encryption** is built but hidden until it has been tested on a real phone.
4. **App ID** is `com.seafarerassistant.app`. It can't change after the app is on the Play Store. Is it OK?

## Known items (not blocking)

- **Tablet Home cards are stretched.** The tablet Home grid fills the screen, so some cards have empty space inside them. They will fill up when certificates and tasks arrive in Phase 2. The final Impeccable reviewer still counts this as open.
- **Dates are typed, not picked.** A date picker sheet is planned for Phase 2.
- **Unfinished tools look unfinished on purpose.** Planner and Navigation show "Coming" lists until their tools arrive.
- **Web preview only:** the browser version uses a fallback database engine. The Android app is not affected.
- **Notification icon:** the reminder notification still needs its own small icon, `ic_stat_notify`.
- **Filipino is partial.** Missing words show in English.
- **Navy icon:** the launcher icon and the old splash images are still navy, not the design colours.
- **Automatic backups are not encrypted.** Daily automatic backups are stored in Documents without a password, and the app says so on screen. A backup you make yourself with a password is encrypted.

## To test on your phone

Install the APK from the GitHub Actions artifact. Then check:
1. Turn on airplane mode, then go through onboarding.
2. PIN and fingerprint unlock. Coming back to the app after 1, 5 and 15 minutes locks it as set.
3. Backup files appear in Files → Documents → SeafarerAssistant → Backups. Copy one to USB-C, then restore from it.
4. Vibration on key presses, the status bar in each theme, and Night red in a dark room.

## Questions for you

1. Public repository and email in history: (a), (b) or (c) above?
2. Do you approve the OFL fonts and the ISC / 0BSD / Zlib libraries?
3. App ID `com.seafarerassistant.app`: OK?
4. Should automatic backups be encrypted too? That means typing a backup password once or using an Android Keystore key. Or is the on-screen notice enough?
5. Should the Templates step be hidden in onboarding until Phase 2 adds real templates?
6. Sea service counts the sign-on day (day 46 of 182). Is that your rule?
7. On tablets the theme switch sits at the bottom of the side menu, not in the top bar. Is that OK?
8. Night progress bars use a dimmer red (#C00000) so they never outshine an Overdue warning. Is that OK?
9. Is a fixed demo PIN (1357) acceptable for the screenshots? It is only set in demo mode.
10. Should "Off" be offered as a backup reminder choice in onboarding?

## Next: Phase 2

Phase 2 starts after your approval: **Me: certificates and personal profile**. It covers:

- full document register with scans
- expiry alerts
- "documents for next contract"
- exports
- CV PDF
- sea service
- contract tracker

It will also fill the Home overdue and expiring-soon cards and add the date picker.

## Owner decisions (13 Dec 2026, at the start of Phase 2)

- Automatic backups stay unencrypted (including scans), with the on-screen notice. Manual backups can still use a password.
- Sea-service target toward 2nd Officer: no default; the owner enters it.
- Repository: the owner will make it private. The email in the three early commits stays in the history.
- Licences: OFL fonts and the ISC / 0BSD / Zlib libraries are approved; pdf-lib (MIT) is approved for PDF export.
- Other Phase 1 questions are unanswered; the current behaviour stays until the owner decides.
