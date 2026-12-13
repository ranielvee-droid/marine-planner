# Phase 1 integration: summary input

Input for `docs/phase-1-summary.md`. Written by the integrator after the four feature reviews
(lock, onboarding, home/ship/me, backup + settings). State on 2026-12-13; nothing committed.

## 1. What was built, per feature

| Feature | Paths | What it does | Unit tests |
|---|---|---|---|
| Onboarding | `src/features/onboarding/**` | 8 steps (welcome, profile, ship, contract, watch, templates, security, backup), full page with its own header and theme toggle. Autosaved draft with resume, IMO check digit / MMSI / call sign checks, derived planned sign-off, watch presets drawn as a 24 h strip, PIN set in a sheet. Finish writes everything in one transaction and refuses a second person. | 38 |
| Home (Dashboard) | `src/features/home/**` | Today (UTC + ship clocks, watches, next watch), overdue / expiring (empty until Phase 2 providers), rest hours (later phase), contract countdown, backup status + reminder. Tablet grid fills the window (rows share the spare height). | 23 |
| Ship | `src/features/ship/**` | Ship particulars and current contract, autosaved field by field; sign-off dialog; add ship without ending an open contract by accident; ships list beside the details on tablets. | 24 |
| Me | `src/features/me/**` | Profile and sea service totals, behind the optional Me lock. | 7 |
| Backup and restore | `src/features/backup/**` | Status, Back up now (optional password), list with share / download / delete, restore with preview, password step and integrity check, full-screen "Restore complete" layer, automatic-backup settings. | 31 |
| Settings | `src/features/settings/**` | Hub + sections: Appearance (theme, swatches, vibration), Language, Units, Time (UTC / ship time, quarter-hour offsets), Alerts, Security (lock module's section), Error log, About. Two panels on tablets. | 31 (incl. security section) |
| Lock | `src/features/lock/**` | App lock overlay and inline Me lock (PIN, fingerprint on Android), set / change / remove PIN, shared attempt guard with cool-down, hardware-keyboard stack. | 64 |
| Shell, core, kit | `src/app`, `src/data`, `src/domain`, `src/lib`, `src/i18n`, `src/design` | Already done before this phase; touched only for the requests below. | 63 + 412 + 68 + 73 + 19 + 60 |

Totals: `npm test` 86 files, **918 tests**, all passing. `npm run test:scripts` 42 passing.

## 2. Integration requests: applied

| Request | Change |
|---|---|
| lock.md 1 (two shell tests assumed the placeholder lock) | `src/app/shell/shell.test.tsx`: LockGate / MeGate tests now type a PIN through the real LockScreen (pin / biometric mocked). |
| lock.md 3, backup-settings.md 3 (one declaration of `/settings/security`) | Dropped from `src/features/lock/routes.tsx`; the settings child route (hub beside the section on tablets) is the only one. `SecuritySettingsScreen.tsx` removed (unused). |
| lock.md 4 (`shell:lock.placeholder` unused) | Removed, together with the unused `shell:placeholder.*`, `FeaturePlaceholder.tsx` and `OnboardingPlaceholder.tsx`. |
| onboarding.md 1 (`loadTemplates` in the onboarding schema) | `src/domain/settings.ts`: `loadTemplates: z.boolean().optional()`; onboarding picks it up automatically. |
| onboarding.md 2 (Back on the first step) | `src/app/shell/backLogic.ts`: `/onboarding` and `/onboarding/welcome` minimise like a root tab; any onboarding step with no history minimises instead of opening Home without a profile. Tests added. |
| onboarding.md 3 (smoke test selector) | `e2e/smoke.spec.ts` waits for `onboarding-step-welcome`. |
| backup-settings.md 1 (`haptics` setting) | New setting key `haptics: boolean` (default true, included in backups). `SettingsProvider` applies `setHapticsEnabled` at start and on change; Appearance autosaves it through `useAutosave`. The localStorage stopgap (`hapticsPreference.ts`, `sa.haptics`) is removed. |
| backup-settings.md 2 (`reminderDays` 0 = off) | Schema `min(0)`; `shouldShowReminder` returns false at 0; "Off" is stored as 0 and the old 365 still reads as Off. Tests added. |
| shell.md 3, home.md 1, backup-settings.md 4 (icons) | `src/design/icons.ts` adds `Telescope`, `LogOut`, `FolderOpen`, `Globe`. Navigation no longer imports lucide-react directly; Sign off has `LogOut`; Restore from file uses `FolderOpen`; Settings Time uses `Globe` (Clock stays reserved for "Due"). |
| home.md 3 (Home screenshot waits for real content) | `home` screenshot route waits for `home-contract-days`; the duplicate `home-dashboard` entry was merged into it. |
| shell.md 5 / 6, backup.md 1, security.md 1.1, shell.md 2 | Already in place (Settings uses `ThemeSwitcher`/`setSetting`, Home reads `backupReminder`, `src/test/setup.ts` guard, `VITE_APP_VERSION` define, screenshots test relaxed). |

## 3. Integration requests: deferred (need native work, a dependency/config owner, or the owner)

- **jeep-sqlite on the web** (shell.md 7.1): bundled sql.js glue does not match the 1.17 wasm; the web build runs on the sql.js fallback (`USE_JEEP_SQLITE_ON_WEB = false`). Fix needs a second wasm file or a version pin (dependency change).
- **Notification small icon** `ic_stat_notify` (security.md 1.2, tooling.md 4): Android resource, outside the web paths.
- ~~Splash / native navy `#0B1220` (shell.md 7.4)~~ Done in the polish pass: launch window, splash and both
  system bars are black with the mark in `night-500` (`drawable/splash_mark.xml`, `drawable/launch_screen.xml`);
  `capacitor.config.ts` and `colors.xml` use token values only; the navigation bar follows `--color-bg` per theme
  below Android 15 (`NavigationBarColorPlugin`). Still navy: the launcher icon and the legacy `splash.png`
  files, which `scripts/make-icons.mjs` generates from its own `BRAND` constants (no longer referenced by the
  launch theme).
- **Documents folder on Android 11+** (backup.md 2.2): verify on device; fallback is `Directory.External`.
- **Kit niceties** (lock.md 5, onboarding.md 5, backup-settings.md 5): `Toggle` trailing slot, `ProgressSteps` `showLabel` and a stronger Night current mark, `KeyValue` stacked alignment, `Segmented` label wrapping ("Night red" wraps at 412 dp). Cosmetic; left to a kit pass.
- **Date picker sheet** (home.md 6.2): dates are typed (with lenient parsing); a kit `DateField` is Phase 2.
- **Dashboard providers** (home.md 6.4): certificates / tasks arrive in Phase 2.
- `/onboarding/pin` stays in the lock module (screenshot route and a deep link target); onboarding embeds `SetPinFlow` instead.

## 4. End-to-end results

`npx playwright test --trace off`, all 5 projects (412x915, 915x412, 1232x1973, 1973x1232, 800x1280): **30 / 30 passed**.

- `e2e/smoke.spec.ts` (shell): first launch to onboarding, theme cycle survives reload, bottom nav vs rail, tab navigation, Night instant cut + red-only DOM walk.
- `e2e/first-run.spec.ts` (new): fresh install -> all 8 onboarding steps with fictional data ("Sample Officer", "M/V Example Carrier", IMO 9074729, today + 6 months, 4-8 watch, PIN set) -> Home shows the contract -> theme toggle visits Day, Dark and Night and returns -> Ship tab shows the ship -> a fresh load shows the app lock -> wrong PIN message -> right PIN unlocks -> Back up now -> the new backup is downloaded and opened (ZIP with `manifest.json` counts person 1 / ship 1, `data.json` holds the ship and person, never the PIN). Every test asserts zero console errors and **zero non-localhost requests**.
- `node scripts/offline-check.mjs`: static OK (55 files), dynamic OK (27 routes, 0 external requests).

## 5. Screenshot set

`npm run screenshots -- --set phase1` -> `docs/screenshots/phase1/` (contact sheet `index.html`):
**27 routes x 5 viewports x 3 themes = 405 PNGs**, no page errors, no blocked requests, no missing cells.
Routes: home, planner, navigation, ship, me, backup, settings hub + appearance / language / units / time /
alerts / security / errors / about, onboarding-pin, lock-app, lock-me, onboarding welcome / profile / ship /
contract / watch / templates / security / backup, kit. A sample was inspected by eye (lock in Night, Home on
a landscape tablet, Settings Time in phone landscape, Backup in Dark, onboarding Templates in Night).

Seed / state mechanism: `?seed=demo` (src/app/seed.ts: fictional person, ship, current contract, 4-8 watch;
the boot scheduler writes the automatic backup), `?backupDemo=1` (an encrypted demo backup), `?preview=1`
(onboarding steps), `?lock=app|me` (forced lock). New: with `?seed=demo&lock=…` the seed stores the
demo-only PIN **1357** when no PIN exists (`seedDemoPin`), so the lock screens show the keypad instead of
"No PIN is set". Consequence: later viewports of the same theme show `onboarding-pin` in "enter current PIN"
mode and Security settings with a PIN set (data persists per theme context).

## 6. Consistency pass

- `scripts/check-i18n.mjs` (+ `npm run check:i18n`, tests in `scripts/check-i18n.test.mjs`): every literal
  key used in `src/` exists in `en` (namespace from the nearest `useTranslation`, plurals allowed, comments
  ignored) and every `fil` file is a subset of `en`. Passing.
- No `console.log`/`debug`/`info` outside the error reporter; no raw colours in features; no direct
  `lucide-react` imports outside `src/design/icons.ts`; one remaining raw icon size (About) moved to tokens.
- Readouts use the numeral face everywhere (`Numeral` or the same `numerals text-numeral-fg` utility).
- Status always appears as `StatusChip` (icon + word); validation and PIN messages use icon + text in the
  status colours, which is message styling, not a status.
- Titles come from route handles; root tabs have no Back, sub-screens do.

## 7. Known gaps

- **Three-panel layout is wired but unused in Phase 1.** `PanelLayout` shows the tool panel at `large`
  (>= 1200 dp, DESIGN.md §8 fit rule), but no Phase 1 screen passes a `tool` panel, so every screen tops out
  at two panels (and Planner / Navigation are a single centred column until their tools exist).
- **Screenshot viewport classes.** The 1232-px "tablet-portrait" viewport is the **large** window class
  (>= 1200), not medium; 800x1280 ("tablet-medium-portrait") is the only medium-class viewport in the set.
  Read the tablet-portrait shots as large-class layouts.

- Web preview only: a hard reload within ~400 ms of typing can lose the last keystrokes (async flush of the
  sql.js image on `pagehide`). The Android app does not reload pages.
- In `?preview=1` the onboarding language choice and the security step write real settings in that
  browser context (screenshot hook only; never reachable in the Android app).
- `/ship/:shipId` has no Back arrow in the app bar (tablets show the list beside it; on phones the Ship tab
  is the way back).
- `MINUTES_PER_DAY` is declared in both `home/dashboard.ts` and `onboarding/model.ts` (a constant, not logic).
- Filipino is partial by design (missing keys fall back to English).
- After adding a ship on a phone the Ship tab keeps its scroll position.

## 8. Verify on device

- Fingerprint: auto-offer on the lock, retry, lockout words, cancel silence; enabling it in Settings and onboarding.
- PIN PBKDF2 time on a mid-range phone; return from background after 0 / 1 / 5 / 15 min with app lock and Me lock.
- Haptics on keys, wrong PIN, unlock, backup done; the Vibration setting turning them off.
- Backups appear in Files > Documents > SeafarerAssistant > Backups; share sheet with the `.seabak`; restore from a USB-C copy; PBKDF2 for encrypted backups.
- Backup reminder notification icon (needs `ic_stat_notify`).
- Numeric keypad for dates (no hyphen key) and Enter moving between onboarding fields on Samsung Keyboard.
- Relaunch mid-onboarding resumes on the same step; Android Back on the first step minimises.
- Status bar icons per theme, Night with the status bar hidden; edge-to-edge insets on Android 15/16.
- SQLCipher / database encryption toggle stays disabled until verified.

## 9. Questions for the owner

1. Demo PIN for screenshots: is a fixed demo-only PIN (1357, only with `?seed=demo&lock=…`) acceptable, or should lock screenshots show the "No PIN" state?
2. Theme control placement: the build shows the three-segment control in the app bar on phones and in the rail footer on tablets (>= 600 wide and tall). DESIGN.md (top app bar row) says the app-bar trailing slot always holds it. Keep the rail-footer placement on tablets (then DESIGN.md is amended), or move it to the app bar on every size? Either way it stays one tap from every screen.
3. Backup reminder "Off" is now a real 0; should Off also be offered in onboarding (today 3 / 7 / 14 days)?
4. Should `/ship/:shipId` show a Back arrow on phones?
5. Night progress fill: `tokens.css` uses #C00000 (night-400) for the progress fill so a long bar is not brighter than the overdue placard (Night rule 5); DESIGN.md's progress-bar row says "Night: always `accent`" (#FF0000). Keep #C00000 and amend DESIGN.md, or follow DESIGN.md?
6. Web build: fix jeep-sqlite (dependency change) or keep the sql.js fallback for the browser preview only?
