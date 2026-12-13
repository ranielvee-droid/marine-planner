# Integration notes: Home (Dashboard), Ship and Me tabs

Paths: `src/features/home/**`, `src/features/ship/**`, `src/features/me/**`, `src/i18n/locales/{en,fil}/{home,ship,me}.json`.
Built against DESIGN.md, docs/architecture.md and the shell route contract (docs/integration-notes/shell.md).

## 1. Routes

| File | Routes | Notes |
|---|---|---|
| `home/routes.tsx` | `{ index: true }` (`/`) | lazy `DashboardScreen`, title `home:title` |
| `ship/routes.tsx` | `/ship`, `/ship/:shipId` | lazy `ShipScreen`, title `ship:title`; `/ship` shows the current contract's ship |
| `me/routes.tsx` | `/me` | lazy `MeScreen`; the router mounts it inside the shell's `MeGate`, so the Me lock applies (no lock code here) |

## 2. Dashboard (`/`)

- **Card order (DOM and phone):** today's duties, overdue, expiring soon, rest hours, contract, backup. (The Quick actions card was removed in the finish pass: it duplicated Back up now and Settings, and DESIGN.md's Quick add FAB stays off for Phase 1.)
  Overdue and expiring sit side by side on phones of 400 dp and wider (order kept).
- **Tablet grid fills the window.** `chooseLayout(windowClass, width, height)` (`home/layout.ts`) measures the shell's
  `<main>` (ResizeObserver): compact = stack; otherwise a 2-column grid, or 3 columns when the content area is at least
  1100 wide and landscape. Areas: grid2 `today today / contract contract / overdue expiring / backup later`; grid3
  `today today contract / overdue expiring contract / backup later later`. The dashboard is at least as tall as `<main>`
  and the auto rows share the spare height (`align-content: stretch`), so there is no blank lower third; content taller
  than the window still scrolls. Each card keeps its reading at the top and its footer at the bottom (`mt-auto`): Today
  shows the 24-hour watch strip (from onboarding, with a now mark), Overdue / Expiring soon centre their 48 dp placard
  tile (solid 48 dp when there are items). Phone landscape (915x412) keeps a scrolling grid.
- **Today's duties:** ship's date (`formatYmd`), UTC and ship time as `Numeral`s, ticking every second and paused while the
  page is hidden (`useClock`), zone label (`formatZoneOffset`), today's watch blocks from the current contract's
  `watch_schedule`; the block being stood is highlighted (selection fill + "On watch now" chip, fades in). Blocks ending
  at 24:00 end at midnight; blocks whose end is not after their start are treated as running across midnight.
  No schedule: EmptyState with "Set watch" (opens the Ship tab, where the watch is chosen). Pattern `none`: a day-work line.
- **Overdue / Expiring soon:** counts from an injectable provider (`home/statusProvider.ts`):
  `DashboardItemsContext` holds a `DashboardItemsProvider { overdue(q), expiringSoon(q) }`; the default
  `emptyItemsProvider` returns `[]`. **Phase 2:** wrap the Dashboard route (or the app) in
  `<DashboardItemsContext.Provider value={combineProviders(certificates, tasks)}>`; items carry
  `{ id, title, source, daysLeft, href? }` and are sorted most urgent first. "Expiring soon" = 3 months
  (`EXPIRING_WINDOW_MONTHS`).
- **Contract:** ship name, rank, sign-on, planned sign-off, days left as `Numeral` xl (negative = "d past sign-off"),
  token progress bar (`ProgressBar`), status chip (ok, due within 30 days and on the day, overdue after). EmptyState when
  there is no current contract.
- **Rest hours:** designed placeholder with a neutral "Later phase" chip (`Badge` is count-only, so `StatusChip` neutral, as
  the shell did for Planner).
- **Backup:** newest successful `manual`/`auto` entry from `backupLogRepo.latest`; status never = overdue (solid),
  24 h or older = due, else OK. "Back up now" calls `createBackupService(db).backupNow()` with a success toast or an
  error toast with Retry, plus haptics. The USB-C reminder shows when `useShellStore.backupReminder` is set **or**
  `shouldShowReminder(settings.backup, now)`; **Done** writes `backup.lastReminderAt` through `useSettings().patchSetting`
  (so the settings context stays in step) and clears the shell flag; **Later** hides it for this visit.
- **Quick actions:** none in Phase 1. The FAB stays off (`fab` not set in the route handle).
- **On contract / Current:** one `CurrentBadge` (`ship/CurrentBadge.tsx`) on Home, Ship and Me: Anchor + word, a plain
  outlined neutral chip. It is a fact, not a status or a selection, so it is neither green nor teal.

## 3. Ship (`/ship`)

- List panel (tablet left, phone below the details): ships with a "Current" chip, "Add ship".
- Particulars (`ShipParticularsCard`): name (required), IMO (`IMO 9074729` accepted, check digit verified), call sign,
  MMSI, flag, type. Rules in `ship/shipForm.ts` (pure). Each field is an `AutosaveField` (`ship/AutosaveField.tsx`):
  `useAutosave` + `AutosaveIndicator` beside the label, flush on blur, invalid text is never written and its message shows
  after the first blur, haptics on save success / failure, `reportError` on failure.
- Contract (`AssignmentCard`): rank, watch (SelectField: 4-8 / 8-12 / 12-4 / day work, writes `watch_schedule`), sign-on,
  contract length, planned sign-off (derived by the repository; the field refreshes when re-derived; a "Use <date>" button
  restores the derived date after a manual override), notes. Dates are typed as `YYYY-MM-DD` with a "Reads as 1 Oct 2026"
  hint (no native date input; there is no date picker in the kit yet).
- **Sign off from this ship** → `Dialog` (alertdialog) with the sign-off date (default ship's date, not before sign-on) →
  `updateAssignment(id, { signOffDate, isCurrent: false })` → success toast with the action **Add new ship** → `Sheet`
  that creates ship + current contract in one transaction (`ship/shipActions.ts`).
- Earlier contracts on this ship: read-only `ListItem`s with dates and length in days. EmptyState "Add your ship" when no
  ship exists.

## 4. Me (`/me`)

Profile (full name, rank: autosaved; preferred language: `useSettings().setSetting('language')`), Security row
(`/settings/security`), designed "Bank and personal details" card with a "Coming in Phase 2" chip (no sensitive data shown,
so `maskSensitive` is not used), and Sea service: every contract with ship, rank, dates and the length as
`<months> mo <days> d`, plus the total in days. Days count sign-on and sign-off days (`me/seaService.ts`).

## 5. Screenshot routes (appended to `scripts/screenshot-routes.json`)

`/?seed=demo` (`home-dashboard`), `/ship?seed=demo` (`ship`), `/me?seed=demo` (`me`), all on the shell's demo seed. No extra
seeding helper was needed. A real "never backed up" state shows only before the scheduler's first automatic backup.

Visual check done at 412x915, 915x412, 1232x1973, 1973x1232 (and 800x1280) in Day, Dark and Night, plus the sign-off dialog
and the Add ship sheet. A DOM walk of the Dashboard in Night found no computed colour with G or B above 0.

## 6. Requests (files outside this module)

1. **`src/design/icons.ts`:** add `LogOut` (or `DoorOpen`) for "Sign off from this ship"; the button has no icon until then.
2. **Date field:** the kit has no date picker sheet yet (DESIGN.md "date opens a date sheet or popover, typing always
   allowed"). Ship dates are typed; swap in a `DateField` when the kit gets one.
3. **Shell screenshot entry `home`** waits for `[data-testid='app-shell'] main`; `[data-testid='home-contract-days']`
   (or `[data-testid='dashboard']`) waits for the real Dashboard content.
4. **Phase 2:** provide certificate/task providers through `DashboardItemsContext` (section 2).

## 6a. Review pass (adversarial reviewer)

Fixed:
- **Add ship while a contract is open** silently ended that contract with no sign-off date (the repository clears
  `is_current` on a new current contract). The sheet now has a "Start my current contract on this ship" toggle, off by
  default while a contract is open (adds the ship only), and a warning naming the open contract when turned on.
  `createShipWithAssignment({ startContract: false })` creates the ship alone. After adding, the screen opens the new ship.
- **Dates from a number pad:** date fields use `inputmode="numeric"`, and Android number pads often have no hyphen.
  `readDate` now also accepts `20261001`, `2026 10 1`, `2026.10.01`, `2026/10/01`; the field shows `2026-10-01` after
  blur (`AutosaveField display`), and the sign-off dialog hint reads the normalised date. Placeholder is translated.
- **Ship form fields were 35 dp wide** at 915x412: the two-column field grid followed the window class (`expanded:`) while
  the detail panel is narrow. Both cards now use a container query (`@min-[640px]:grid-cols-2`).
- **Dashboard read failure** left Today and Contract as pulsing skeletons forever; they now show their title, an error
  notice and Retry (`home-today-error`, `home-contract-error`).
- **Portrait tablet** cards were stretched with large empty areas (see section 2).
- "Next watch in" duration is now in the numeral face; Ship's earlier-contract day unit is translated; Me's icon uses
  `ICON_SIZES`/`ICON_STROKE`.

Checked and fine: Night DOM walk (Home, Ship, sign-off dialog, Add ship sheet, Me) finds no colour with G or B above 0;
no console errors or non-localhost requests; autosave survives typing then navigating away and a reload; invalid IMO,
negative months and an empty name are never written. A hard page reload within the 400 ms debounce can lose the last
keystrokes on the web preview (the flush on `pagehide` is async); not an issue in the app, which does not reload.
Tests: `home/__tests__/review.test.tsx`, `ship/__tests__/review.test.tsx` (also fil ⊆ en key parity for the three
namespaces), one new case in `shipActions.test.ts`.

## 7. Tests

`home/__tests__/dashboard.test.ts` (days left incl. zero and negative, progress clamp, backup thresholds at 24 h,
future/garbage timestamps, on-watch across midnight and for wrap-around blocks, next watch wrap, clocks, layout choice,
provider merge), `home/__tests__/DashboardScreen.test.tsx` (card order and empty states, countdown + on-watch, Back up now
success / failure toasts, recent backup OK, reminder Done writes `lastReminderAt`), `ship/__tests__/shipForm.test.ts`,
`ship/__tests__/shipActions.test.ts` (sign-off and add-ship rows on sql.js), `ship/__tests__/ShipScreen.test.tsx`
(empty state, autosave of a valid field, invalid IMO never written, planned sign-off re-derived, sign-off dialog writes the
row and offers Add new ship, sign-off before sign-on refused), `me/__tests__/seaService.test.ts`,
`me/__tests__/MeScreen.test.tsx`, plus the review tests (6a). 54 tests.
