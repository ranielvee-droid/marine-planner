# Integration notes: app shell (`src/app/**`, entry, Planner/Navigation landings, e2e)

Built against DESIGN.md (binding) and docs/architecture.md §3, §6, §9. Where the brief and
DESIGN.md disagreed, DESIGN.md won; deviations are listed in section 8.

## 1. What runs where

| File | Job |
|---|---|
| `index.html` | Inline script paints `data-theme` from `localStorage['sa.theme']` before the first frame (`auto` resolves to day/dark only, never night). `viewport-fit=cover`, `interactive-widget=resizes-content`, `color-scheme`. |
| `src/main.tsx` | Imports `fonts.css`, `tokens.css`, `app/app.css`; `initTheme(readInitialTheme())`; `initI18n(navigator.language)` so the splash has words; renders `<App/>` in StrictMode. |
| `src/app/App.tsx` | `ErrorBoundary` > `BootGate` > `AppProviders` > `RouterProvider`. Applies the boot start route to the initial URL once and strips `?seed=demo`. |
| `src/app/boot.ts` | `boot(deps?)` per §3, every dependency injectable. Returns `{ db, repos, settings, startRoute, bootErrors, backend, platform, stop }`. Pure decisions exported and tested: `decideStartRoute`, `scopesToLockAtBoot`, `resolveBootTheme`, `shouldRetryWithSqlJs`, `initialRedirect`, `isSeedRequested`, `createAppStateHandler`. |
| `src/app/BootGate.tsx` | Splash (token colours, app mark, no spinner for 300 ms, then `Spinner` + "Starting…"); designed error screen with **Retry** and **Export error log** (text file: Documents/SeafarerAssistant on Android, download on web). StrictMode-safe (boot runs once per attempt). |
| `src/app/ErrorBoundary.tsx` | `ErrorBoundary` (reports `source: 'react'`), `CrashScreen`, `RouteErrorScreen` (route `errorElement`, keeps the shell chrome for screen errors). |
| `src/app/providers/*` | `DbProvider`/`useDb()`/`useRepos()`, `SettingsProvider`/`useSettings()`, `AppProviders` (I18nextProvider + both). |
| `src/app/router.tsx` | `buildRoutes()`, `createAppRouter()` (browser router; hash router only on `file:`). |
| `src/app/shell/*` | `AppShell`, `TopBar`, `BottomNav`, `NavRail`, `PanelLayout` (+ `panels.ts`), `OfflineBadge`, `QuickAddButton`, `BackHandler` (+ `backLogic.ts`), `LockGate`/`MeGate`, `RootLayout`, `RouteFallback`, `NotFound`, `FeaturePlaceholder`, `OnboardingPlaceholder`, `routeHandle.ts`, `navItems.ts`. |
| `src/app/shellStore.ts` | `useShellStore`: `backupReminder` (Dashboard card), `backend`. |
| `src/app/seed.ts` | Fictional demo data (section 6). |
| `src/app/systemBars.ts` | Android status bar per theme (Day dark icons; Dark light icons; Night hidden). |

Boot order as built: initPlatform → openDatabase (web: retry once with sql.js if the first open throws)
→ `setErrorSink` + `installGlobalErrorHandlers` → (seed if `?seed=demo`) → settings → `initI18n(language)`
→ theme (`resolveBootTheme`: the setting wins; an `auto` setting adopts an explicit localStorage mirror)
→ security (`hasPin()` then `lockAll(computeScopesToLock(security))`) → start route → background services.

Background services (`startBackgroundServices`): the backup scheduler runs once a person exists
(nothing to back up before onboarding); its result sets `useShellStore.backupReminder` and a failed auto
backup raises an error toast. `App.addListener('appStateChange')` records the hide time and, on resume,
re-reads the security setting, re-runs the scheduler and locks via `shouldLockAfterBackground`.
Android Back is in `BackHandler` (needs the router): `closeTopOverlay()` first, then root tab →
`App.minimizeApp()`, sub-screen → `navigate(-1)`, deep link without history → Home.

Theme persistence: `SettingsProvider` subscribes to `useThemeStore`; any theme change (the one-tap
`ThemeToggleButton`, Settings' `ThemeSwitcher`) is written to the `theme` setting, the Android bars
follow, and entering Night the first time shows the one-time "Night theme on…" snackbar
(`localStorage['sa.nightHintShown']`). `useSettings().setSetting('language', …)` also calls `changeLanguage`.
There is no haptics setting key yet; when Settings adds one, call `setHapticsEnabled` in `SettingsProvider`.

## 2. Route-handle contract (`src/app/shell/routeHandle.ts`)

```ts
interface RouteHandle {
  titleKey?: string     // i18n key WITH namespace: 'ship:title', 'shell:titles.home'
  showBack?: boolean    // ArrowLeft in the app bar (sub-screens); root tabs leave it off
  fab?: boolean         // Quick add FAB (Phase 1: off everywhere)
  hideTopBar?: boolean  // screen draws its own header
}
// { path: '/ship/edit', handle: { titleKey: 'ship:editTitle', showBack: true } satisfies RouteHandle, ... }
```
The deepest matching route that sets a field wins for that field. Without `titleKey` the bar shows the app name.
The FAB raises `window` event `sa:quick-add` (`QUICK_ADD_EVENT`) unless given `onClick`.

## 3. `routes.tsx` contract (every feature)

- `export const routes: RouteObject[]` — no other exports.
- **Absolute paths.** Home uses `{ index: true }`; the others `'/ship'`, `'/me'`, `'/settings'`, `'/backup'` and
  children (`'/ship/edit'` …). The placeholders use `'/ship/*'` etc.; replace them freely.
- Mounted inside the shell (app bar + bottom nav / rail): home, planner, navigation, ship, me (wrapped in
  `MeGate`), settings, backup, lock. Outside the shell, full page: onboarding, dev. Onboarding must draw its own
  header **with a theme control** and, when done, `navigate('/', { replace: true })` (boot only redirects the
  initial URL once).
- Lazy screens: `const X = lazy(() => import('./X'))` + `Component: X` (AppShell's `Suspense` shows a sized
  skeleton after 150 ms; add `// eslint-disable-next-line react-refresh/only-export-components` above the
  `lazy` line), or React Router's `lazy:` property.
- Screen errors are caught by a pathless `errorElement` inside the shell, so the chrome stays.
- Two/three panels: `<PanelLayout list detail tool compactPanel? stackOnCompact? />`. Panel counts:
  compact 1, medium 2, expanded 2, large (≥ 1200) 3 (DESIGN.md §8 fit rule `80 + 360 + 360 + 400`).
  Each panel scrolls on its own. On compact, `stackOnCompact={['detail','list']}` renders a column instead.
- Data: `const db = useDb(); const { persons } = useRepos(); persons.first(db)`. Settings: `useSettings()`.
- Tests: `await renderWithProviders(<Screen/>, { route, routes?, db?, settings? })` from `@/test/utils`
  (returns `db` and `router`; call `cleanup()` in `afterEach` and `db.close()`).

## 4. LockScreen props contract (`src/features/lock/LockScreen.tsx`, placeholder now)

```ts
export interface LockScreenProps { scope: 'app' | 'me'; onUnlocked?: () => void }
export function LockScreen(props: LockScreenProps): JSX.Element
```
`LockGate` renders `<LockScreen scope="app" onUnlocked={…}/>` in a fixed `z-60` layer over everything (the app
underneath is `inert`, state kept) while `useLockStore` says `app` is locked; `MeGate` replaces the Me screens
with `<LockScreen scope="me" …/>`. `onUnlocked` clears the scope in the store; the lock screen itself only
verifies. The placeholder calls `onUnlocked` at once. Keep the named export and the props.

## 5. Screenshot routes

`scripts/screenshot-routes.json` lists `/?seed=demo`, `/planner?seed=demo`, `/navigation?seed=demo` and
`/dev/kit`. A feature adds `{ "path": "/ship?seed=demo", "name": "ship", "waitFor": "<css selector>" }`:
the seed query makes the run start with demo data (the screenshot script keeps one browser context per theme,
so the data persists across that theme's routes). Prefer a `data-testid` on something your screen renders
last as `waitFor`. Shots for the shell module were checked at 412×915, 915×412, 1232×1973, 1973×1232 in
Day, Dark and Night; a DOM pass in Night found no computed colour with G or B above 0.

## 6. Demo seed (`?seed=demo`)

Loaded only when the URL has `?seed=demo` (dev and production builds alike, so `vite preview` works); without
the query `seed.ts` is never imported. Idempotent (skips when a person exists). Creates, in one transaction:
person "Sample Officer" (Third Officer), ship "MV Example Carrier" (IMO 9074729, call sign XMPL1,
flag "Example Flag", bulk carrier), a current 6-month contract signed on 45 days ago, a 4-8 watch, sets
`onboarding.completedAt`, and stores the theme the page was opened with. All of it is fictional. The query
is removed from the URL after boot.

## 7. Requests (files outside this module)

1. **jeep-sqlite on the web is broken (tooling/data).** `jeep-sqlite` 2.8.0 bundles an older sql.js glue; it
   cannot instantiate the sql.js **1.17** wasm in `public/assets/sql-wasm.wasm` (`LinkError: Import #34 "a" "I":
   function import requires a callable`). Emscripten aborts without rejecting, so `initWebStore()` hangs until
   `initPlatform`'s 10 s timeout and the console fills with errors. The shell therefore boots the web build on
   the sql.js fallback directly (`USE_JEEP_SQLITE_ON_WEB = false` in `src/app/boot.ts`; Android is unaffected).
   Fix: serve the wasm matching jeep's bundled glue under a separate path and set `wasmpath` on the
   `<jeep-sqlite>` element in `initPlatform`, or pin sql.js to jeep's version; then flip the flag (the
   storage-fallback toast and the retry path are already wired).
2. **`scripts/screenshots.test.mjs`** asserts `routes[0].path === '/'`. The shell's routes need `?seed=demo`
   (a bare `/` shows onboarding on the first viewport and Home on the next, since data persists per theme).
   Please relax it to `routes[0].path.startsWith('/')` (one line). Until then `npm run test:scripts` has 1 failure.
3. **`src/design/icons.ts`**: add `Telescope` (celestial position lines). `NavigationScreen` imports it from
   `lucide-react` directly until then.
4. **`capacitor.config.ts` / Android**: `NAVY` `#0B1220` (splash, WebView background, status bar) is not a
   DESIGN.md token; DESIGN.md Night rule 2 wants the splash black with the mark in `night-500` in all themes.
   `index.html`'s `theme-color` now starts at Dark `bg` (#07192F) and is overwritten from tokens at runtime.
5. **Settings module**: use `useSettings().setSetting('theme', …)` or `ThemeSwitcher` (persisted either way);
   the Error log screen can reuse `buildErrorReport` / `exportErrorReport` from `src/app/errorLogExport.ts`.
6. **Home module**: read `useShellStore((s) => s.backupReminder)` for the backup reminder card; on dismiss call
   `createBackupService(db).acknowledgeReminder()` then `useShellStore.getState().setBackupReminder(false)`.

## 8. Deviations

- **Theme control in the bar is the one-tap cycle (`ThemeToggleButton`)**, per the shell brief, not the
  three-way `ThemeSwitcher` DESIGN.md puts in the app bar. Consequence (DESIGN.md Night rule 10): leaving Night
  goes to Day. Placement: phone app bar; rail footer at ≥ 600 wide; on short windows (< 600 tall, phone
  landscape) the rail footer would fall off screen, so the app bar carries the toggle and Settings there.
- **Panel counts:** `lib/layout.panelsFor('expanded')` returns 3, but DESIGN.md §8 allows the tool panel only
  when `80 + 360 + 360 + 400 ≤ width` (≥ 1200, `large`); `PanelLayout` follows DESIGN.md (`panels.ts`).
- **Upcoming items are informational rows, not disabled rows.** The brief said disabled `ListItem` + "Later
  phase" badge; disabled text is 2.12:1 in Night (DESIGN.md: never essential), so the rows are non-interactive
  (no button role, no chevron) at full contrast, each with a neutral "Later phase" `StatusChip` (the `Badge`
  component is count-only) under its description.
- **The offline badge** shows in the app bar from medium up; on phones the bar has no room beside the title,
  the toggle and Settings.
- **Snackbar offset** above the phone bottom bar is `--toast-offset: 80px` (64 bar content + 16 gap; the viewport
  adds the inset itself), set by `RootLayout` only while the shell is on screen.
- `/dev/kit` renders outside the shell (full page, its own toolbar).

## 9. Tests

- Unit: `src/app/boot.test.ts` (decisions, boot with injected deps incl. sql.js retry and security failure,
  auto-lock handler, demo seed), `src/app/shell/shell.test.tsx` (BottomNav vs NavRail by mocked window class,
  active tab, theme toggle calls `cycle` and really changes `data-theme`, route-handle merge, PanelLayout
  counts, Back decisions with mocked navigate, LockGate/MeGate). 36 tests incl. `src/test`.
- E2E: `e2e/smoke.spec.ts` — boots to `/onboarding` with no person, theme cycles day → dark → night and survives
  a reload, bottom tabs < 600 / rail ≥ 600, tab navigation; every test asserts zero console errors and zero
  non-localhost requests. Run: `npx playwright test --trace off --project=phone-portrait --project=tablet-landscape`.
- Review pass (adversarial): `src/app/review.test.tsx` (instant theme cut, the `index.html` first-paint script
  incl. `theme-color`, auto-lock after a settings change made while running, Back under the app lock, toast
  offsets, soft-keyboard detection, initial URL in browser and hash routing, shell contrast pairs computed from
  `tokens.css`, i18n completeness of `shell:` keys and fil ⊆ en, route-error heading level),
  `src/app/services.test.ts` (scheduler starts once onboarding creates the person; lock follows a security
  change made after boot), one AppShell IME test, and an e2e Night test (instant cut + DOM red-only walk).

## 10. Review fixes (shell review pass)

- **Theme switches are an instant cut.** Every component with `transition-colors` used to cross-fade into the
  new theme (measured: the app bar faded navy → black over ~100 ms on entering Night, i.e. blue light on a dark
  bridge). `src/app/instantThemeSwitch.ts` wraps `useThemeStore.setState().setTheme` once at start-up
  (`main.tsx`): it sets `data-theme-switching` on `<html>` *before* `applyTheme()` forces the style update, and
  clears it two frames later; `app.css` turns all transitions off under that attribute. Anything that changes
  the theme through the store (toggle, `ThemeSwitcher`, `useSettings().setSetting('theme')`) gets the cut.
- **`index.html`** also sets `<meta name="theme-color">` to the theme's `--color-bg` before first paint, so a
  Night launch no longer starts with a navy browser/status bar (the values mirror `tokens.css`; a unit test
  compares them).
- **Auto-lock reads the security setting at resume time**, not the boot copy: turning the app lock on in
  Settings now takes effect on the next return from the background without a restart.
- **Backup scheduler after onboarding:** it re-checks for a person on each resume, so it starts in the same
  session onboarding finishes (it used to wait for the next launch).
- **Android Back while the app lock is up** leaves the app; it no longer navigates underneath the lock screen.
- **Phone bottom bar hides while the IME is open** (DESIGN.md §8), via `useSoftKeyboardOpen()`
  (`src/app/shell/useSoftKeyboardOpen.ts`): a focused text field (not `inputmode="none"`) plus a window at least
  120 px shorter than its tallest height at that width. The FAB hides with it.
- **Quick add FAB** sits 16 above the bar (`bottom: 80 + inset`, was 96) and, when a route shows it on a phone,
  the snackbar offset becomes 152 px so the snackbar clears the FAB (`toastOffsetFor`, `shell/toastOffset.ts`).
- **Day rail labels** use `text` (13.64:1 on `bg-sunken`): `text-muted` (6.58) and `accent-text` (6.28) miss
  Day's 7:1 floor for essential text. Selection stays visible through the pill, the accent icon and
  `aria-current`. Deviation from DESIGN.md's "accent-text label" for the selected rail item, Day only.
- **Initial URL in hash routing** (`file:` origins) redirects inside the hash (`#/onboarding`) instead of
  rewriting the document path (`src/app/initialUrl.ts`).
- **Boot notices** (storage fallback) are shown once per boot even under StrictMode's double effects.
- **Route error screen inside the shell** uses an `h2` (the app bar owns the page's `h1`).
