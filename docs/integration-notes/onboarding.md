# Integration notes: onboarding (`src/features/onboarding/**`)

Namespace `onboarding` (`src/i18n/locales/en/onboarding.json` complete, `fil/onboarding.json` partial).
Built against DESIGN.md, docs/architecture.md §3, §4, §7 and the shell route contract.

## 1. Routes

`src/features/onboarding/routes.tsx` exports `routes` (no other exports), mounted by the router outside the
shell (full page):

| Path | Screen |
|---|---|
| `/onboarding` | Resumes at the saved step (draft). With no draft (first launch) it *is* the welcome step, so the boot redirect target stays `/onboarding`. |
| `/onboarding/:step` | `welcome · profile · ship · contract · watch · templates · security · backup`. A step not reached yet (or unknown) redirects to the furthest step reached. |

The lock module's `/onboarding/pin` (inside the shell) is a static path and outranks `/onboarding/:step`;
onboarding does not use it (see section 4).

Both routes are lazy (`OnboardingScreen` is its own chunk, about 37 kB). Handles set `titleKey: 'onboarding:title'`
and `hideTopBar: true`; the screen draws its own compact top bar: app mark, title, `AutosaveIndicator`, one-tap
`ThemeToggleButton`.

## 2. Behaviour

- **Draft.** The whole answer set is one object (`OnboardingDraft`, `model.ts`) autosaved through
  `useAutosave` (400 ms debounce, flush on blur/hide/pagehide/unmount) into `saveDraft(db, 'onboarding', …)`,
  i.e. the row `draft.onboarding`. It carries `step` and `furthest`. `repairDraft()` turns anything stored into a
  usable draft field by field (a corrupt draft never blocks onboarding).
- **Resume.** On mount the screen reads the draft and the first person. With a saved draft and the bare
  `/onboarding` URL (a relaunch), it rebuilds the history `welcome … saved step` so Back walks back through the
  steps instead of leaving the flow.
- **Already set up.** If a person exists, the screen shows a designed "Setup is complete" state with "Go to Home"
  instead of the flow, so Finish can never create a second person.
- **Validation** (`model.ts`): only the ship name is required. IMO optional, `normalizeImo` + `isValidImo`; the
  check-digit error shows as soon as seven digits are typed. MMSI optional, `isValidMmsi` (spaces ignored). Call
  sign `normalizeCallSign`, 2–8 letters/digits. Contract months 1–12 whole numbers. Dates typed as digits
  (numeric keypad) and masked to `YYYY-MM-DD` (no native date input, DESIGN.md). Hand-set sign-off must be after
  sign-on. Custom watch blocks: 30-minute grid, no overlap. Errors show after blur or a Next attempt and clear the
  moment the value is valid; Next is never pre-disabled (it focuses the first invalid field).
- **Keyboard.** Enter in a text field moves to the next field (`enterKeyHint` next/done); in the last one it acts
  as Next.
- **Language** (profile step) calls `useSettings().setSetting('language', …)` at once, so i18next switches live and
  the choice survives a relaunch before Finish.
- **Watch.** Five patterns as radio rows (see deviations), a 24-hour strip (`WatchStrip.tsx`, token fills,
  4-hour ticks in the numeral face), and for Custom two blocks edited with − / + in 30-minute steps.
- **Finish** (`finish.ts`, `finishOnboarding(db, draft)`): one `db.transaction` creates the person, the ship,
  the contract (`is_current = 1`, rank from the profile, planned sign-off = hand-set or derived with
  `addMonthsYmd`), the watch schedule (`none` stored with no blocks), writes `language`, `backup`
  (`autoDaily`, `reminderDays`, keeping `keep`), `onboarding` (`completedAt`, templates choice) and clears the
  draft. Any failure rolls the whole thing back and keeps the draft; the screen shows an error notice and the
  answers stay. An invalid draft throws `OnboardingIncompleteError(step)` before writing, and the flow returns to
  that step. Then `SettingsProvider` state is refreshed, a success toast + haptic, `navigate('/', { replace: true })`.
- **Adaptive.** Compact: one step per screen, the kit `Stepper` (marks only) under a "Profile · Step 2 of 8" line,
  sticky Back / Next bar (56 dp). Medium and wider: steps list on the left (`bg-sunken`, done steps carry a Check,
  reached steps are buttons) and the current step on the right (max 640 wide, container queries for its two-column
  rows). Steps enter with a 240 ms shared-axis slide (none under reduced motion, none on first paint).

## 3. Screenshot / preview hook

`?preview=1` (dev builds, or any build together with `?seed=demo`) opens onboarding although the demo profile
exists, lets every step open directly, and makes Finish write nothing (an info toast says so). Read once in
`routes.tsx` at module load (the shell strips `?seed=demo` after boot), like `devLock.ts`. The Android app never
receives a query string. `scripts/screenshot-routes.json` now has `onboarding-welcome`, `-ship`, `-contract`,
`-watch`, `-security`, `-backup`. No other seeding helper was needed: the visual check drove the real flow
from a fresh browser context (fill, validate, reload to resume, finish to Home).

## 4. Deviations from the brief

1. **Security step opens `SetPinFlow` in a Sheet** instead of navigating to `/onboarding/pin`. That route is
   mounted inside the shell, so it would show the bottom navigation (a way out of onboarding with no profile) and
   lose the onboarding header and progress. The lock note offers embedding as the alternative; the step writes
   `security.appLock = true` in `onSaved` and `biometric` from `onDone`, exactly like `SetPinScreen`. After a PIN
   exists the step offers toggles for app lock, the Me lock and (only when `getBiometricAvailability().available`)
   fingerprint, which needs one successful `authenticateBiometric` first. "Skip for now" is the Next button's label
   on this step until app lock is on.
2. **Watch pattern is a radio-row group, not `Segmented`.** Five segments need 440 dp at the kit's 88 dp minimum
   and do not fit a 412 dp phone (380 dp content); the rows also show each pattern's hours in the numeral face.
   Same radiogroup semantics (roving tabindex, arrow keys, `aria-checked`), selection per the state grammar.
3. **`onboarding.loadTemplates`** is not a field of `onboardingSettingSchema`, so zod would strip it. Until request 1
   lands, the choice is stored as `onboarding.draft.loadTemplates`; `onboardingSettingValue()` switches to the
   top-level field automatically once the schema has it, and `readLoadTemplates(settings.onboarding)` (exported from
   `finish.ts`) reads either place. The phase that loads templates should use `readLoadTemplates`.
4. Full name is optional (the brief marks only the ship name as required).

## 4a. Review fixes (adversarial pass)

- **Second person on a repeated Finish.** The "already set up" guard ran only on mount, and the in-flow guard was a
  state flag, so two submits in one frame, or a profile created elsewhere while the flow was open (second window,
  restore), could insert a second person. `finishOnboarding` now checks `getFirstPerson` inside the transaction and
  throws `AlreadyOnboardedError` (nothing written); the flow also guards with a ref and, on that error, shows an
  info toast (`finish.alreadyDone`) and opens Home.
- **Step change lost on a quick relaunch.** Next/Back only reached the draft after the 400 ms autosave debounce, so
  killing the app right after Next resumed one step back. A step change is now a commit point: the flow flushes the
  autosave as soon as `step`/`furthest` change. (On the web preview the database image itself is persisted with a
  further 300 ms debounce in `src/data/db`; on Android the write is immediate.)
- **Watch blocks out of step with the pattern.** `repairDraft` kept any stored block list, so a preset with a stale
  or empty list drew the wrong strip. Presets and "none" now always take their own blocks; custom keeps a stored
  pair or starts from the 4-8 hours.
- **Rank placeholder read as a value.** "Third Officer" in the placeholder looked filled in, so a blank rank could be
  saved by mistake; it now reads "For example, Third Officer" (nothing is pre-filled, per the brief).
- Known, not changed: in `?preview=1` the profile language and the security step still write real settings (and a
  real PIN) in that browser context; preview is a screenshot hook only.

## 5. Requests (files outside this module)

1. **`src/domain/settings.ts` (data):** add `loadTemplates: z.boolean().optional()` to `onboardingSettingSchema`.
   Nothing else to change; onboarding picks it up at runtime.
2. **Shell `BackHandler` / `backLogic.ts`:** treat `/onboarding` and `/onboarding/welcome` like a root tab (minimise
   the app). Today Android Back on the first step with no history goes to `/` (Home with no profile). On later
   steps the flow rebuilds history, so Back already walks through the steps.
3. **`e2e/smoke.spec.ts`:** the first-launch test may look for `getByTestId('onboarding')` (the frame) or
   `onboarding-step-welcome` instead of `onboarding-placeholder`; the URL stays `/onboarding` on first launch.
   `src/app/shell/OnboardingPlaceholder.tsx` is no longer used.
4. **Lock module (optional):** `/onboarding/pin` can be dropped from `src/features/lock/routes.tsx` if nothing else
   links to it; onboarding embeds `SetPinFlow`.
5. **UI kit (optional):** `ProgressSteps` compact variant squeezes the current step name next to 8 marks at 412 dp
   ("Welco/me"); onboarding hides that label visually (kept for screen readers) and prints it above. A `showLabel`
   prop would remove the arbitrary-variant classes. In Night the current mark (`accent-muted` #1A0000 + red frame)
   is close to a future mark (`surface` + `border-strong` frame); a 2 dp `accent` frame on the current mark only, or
   the number in strong weight, would separate them by more than the frame tint.
6. **`src/design/icons.ts` (optional):** a watch glyph (e.g. `Timer` or `Hourglass`) for a future watch section;
   onboarding uses none because `Clock` is reserved for "Due".

## 6. Tests

`src/features/onboarding/__tests__/`: `model.test.ts` (IMO check digit vs length, MMSI, call sign, months
range, derived and hand-set sign-off incl. month-end clamp, date mask, presets → blocks, custom nudges and overlap,
draft repair, first invalid step), `finish.test.ts` (sql.js DB: draft round trip, finish creates exactly the right
rows with `is_current = 1` and clears the draft, custom/none watch and blank optional fields, incomplete draft writes
nothing, a mid-transaction failure rolls everything back and keeps the draft, templates choice),
`OnboardingScreen.test.tsx` (welcome → profile → Back, live language switch stored, resume at the saved step with
Back to the previous one, ship name and IMO messages, autosave into the draft, Finish to Home, "already set up"),
`preview-i18n.test.ts` (preview hook gating, `fil` keys are a subset of `en`). Review pass added: concurrent and
repeated finish create one person, a profile appearing mid-flow is not duplicated, double submit, step saved at once
on Next, watch blocks repaired to the pattern. 38 tests.

## 7. Verify on device

- Numeric keypad for the date fields (`inputmode="numeric"`) and Enter moving between fields on Samsung Keyboard.
- `SetPinFlow` in the sheet, then the fingerprint toggle with a real sensor.
- Relaunch mid-flow (kill the app on step 5): resumes on step 5 and Android Back walks to step 4.
