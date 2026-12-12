# Seafarer Assistant — Architecture (Phase 1 contract)

This document is the contract between modules. Implementers build against it; integrators wire by it. Product truth lives in `PRODUCT.md`; visual decisions live in `DESIGN.md`; the owner's full brief is the plan file referenced in `docs/phase-1-summary.md`.

## 1. Stack and versions

| Concern | Choice | Notes |
|---|---|---|
| UI | React 19, TypeScript 5.9 (strict), Vite 7 | `@/` alias → `src/` |
| Styling | Tailwind CSS 4 via `@tailwindcss/vite`; tokens in `src/design/tokens.css` (`@theme` + `[data-theme]` blocks) | No hard-coded colours in components; use semantic tokens only |
| Animation | `motion` (Framer Motion successor): `import { motion, AnimatePresence } from 'motion/react'` | Durations/easings from `src/design/motion.ts`; honour `prefers-reduced-motion` |
| Icons | `lucide-react`, re-exported from `src/design/icons.ts` | One stroke weight; decorative icons `aria-hidden`; icon-only buttons need `aria-label` |
| Routing | `react-router` 7 (`createBrowserRouter`, `RouterProvider`) | Routes assembled in `src/app/router.tsx` from each feature's `routes.tsx` |
| State | React state + `zustand` stores for cross-cutting state (theme, lock, toasts, layout) | Persistent data always goes through repositories, never only in stores |
| Validation | `zod` 4 | Schemas in `src/domain/schemas.ts`; used for backup import and forms |
| Dates | `date-fns` 4 + `@date-fns/tz` | Store ISO 8601 UTC strings (`2026-12-12T15:04:05.000Z`); dates-only as `YYYY-MM-DD` |
| i18n | `i18next` + `react-i18next` | One JSON per feature per language under `src/i18n/locales/<lng>/<feature>.json`, deep-merged at init. English complete; Filipino (`fil`) partial with fallback to `en` |
| Native shell | Capacitor 8 (`@capacitor/core`, `@capacitor/android`) | Node 22; compileSdk 36; minSdk 26 |
| Database | `@capacitor-community/sqlite` 8 (Android: SQLite/SQLCipher; web: `jeep-sqlite` on sql.js + IndexedDB) | Tests use `sql.js` directly in Node |
| Files | `@capacitor/filesystem`, `@capawesome/capacitor-file-picker`, `@capacitor/share` | Web fallbacks: `<input type=file>`, Blob download |
| Security | `@aparajita/capacitor-biometric-auth`, `@capacitor/preferences`, WebCrypto | PIN hash stored in Preferences, not in the database |
| Notifications | `@capacitor/local-notifications` | Phase 1 uses it only for the backup reminder (permission requested lazily) |
| Haptics | `@capacitor/haptics` wrapped in `src/data/platform/haptics.ts` | No-op on web |
| Zip | `fflate` | Backup container |
| Tests | Vitest 4 (jsdom), Testing Library, Playwright 1.63 (preinstalled browser) | `npm test`, `npm run e2e`, `npm run screenshots` |

Everything is bundled. **No network request may ever be made** (no CDN, remote font, API, analytics). `scripts/offline-check.mjs` fails the build if `dist/` references an external URL or if the app attempts any non-local request while running.

## 2. Directory layout and ownership

```
src/
  main.tsx                 entry; applies saved theme before React mounts; renders <App/>
  app/                     [shell module] App, providers, boot sequence, router, adaptive shell
    App.tsx  boot.ts  router.tsx
    providers/  (ThemeProvider, DbProvider, ToastProvider, I18nProvider)
    shell/      (AppShell, TopBar, BottomNav, NavRail, PanelLayout, QuickAddButton, BackHandler)
  design/                  [ui-kit module] tokens.css, fonts.css, icons.ts, motion.ts, components/*
  domain/                  [data module] types.ts, schemas.ts, status.ts, ids.ts, settings.ts (keys + defaults)
  data/
    db/                    [data module] Database interface, sqljs + capacitor implementations, migrations, open()
    repositories/          [data module] persons, ships, assignments, watchSchedules, settings, errorLog, backupLog, attachments
    autosave/              [backup module] useAutosave, drafts
    backup/                [backup module] format, export, import, crypto, storage, scheduler
    security/              [security module] pin, lock store, biometric, dbEncryption
    platform/              [integrator] capacitor.ts (isNative, platform), haptics.ts, files.ts, notifications.ts, errorReporting.ts
  features/
    onboarding/            [onboarding module]
    dashboard/             [home module]
    ship/                  [home module] ship particulars (basic) + Ship tab
    me/                    [home module] profile basics + Me tab
    planner/  navigation/  [home module] tab landing screens with designed empty states ("built in a later phase")
    backup/                [backup module] Backup & Restore screens
    lock/                  [security module] lock screen (PIN pad, biometric), security settings section
    settings/              [settings module] Settings hub: theme, language, units, time, alerts, ship profile link, backup link, security link, error log, about/privacy
    dev/                   [ui-kit module] /dev/kit component gallery (all states, all themes) used for screenshots and reviews
  i18n/                    index.ts + locales/en/*.json + locales/fil/*.json (one file per feature)
  lib/                     layout.ts (window classes), dates.ts, format.ts, text.ts
  test/                    setup.ts, utils.tsx (renderWithProviders, makeTestDb)
e2e/                       Playwright specs
scripts/                   screenshots.mjs, offline-check.mjs, make-icons.mjs
android/                   Capacitor Android project (generated, then configured)
assets/                    icon/splash sources for @capacitor/assets
docs/                      architecture.md, screenshots/, phase summaries, integration-notes/
```

Ownership rule for parallel work: a module edits only its own directories plus its own `src/i18n/locales/*/<feature>.json` and its own `features/<x>/routes.tsx`. If a module needs a change in a shared file (router, providers, types, tokens), it writes the request to `docs/integration-notes/<module>.md` and the integrator applies it.

## 3. Boot sequence (`src/app/boot.ts`)

1. `main.tsx` imports `design/fonts.css`, `design/tokens.css`, `app/app.css`; reads `localStorage['sa.theme']` (a mirror of the setting) and sets `document.documentElement.dataset.theme` before rendering, so there is no flash.
2. `<App/>` renders `<BootGate/>`: a token-coloured splash (no spinner for the first 300 ms) while `boot()` runs:
   a. `initPlatform()`: on web, define the `jeep-sqlite` custom element (`import { defineCustomElements } from 'jeep-sqlite/loader'`), append `<jeep-sqlite>` to `document.body`, `await customElements.whenDefined('jeep-sqlite')`, then `sqlite.initWebStore()`.
   b. `openDatabase()` → runs migrations → `Database`.
   c. Load settings (`settingsRepo.getAll()`), init i18n with the saved language, apply theme from settings (overrides the mirror).
   d. Security: if an app PIN exists → `lockStore.lock('app')`.
   e. Decide start route: no `person` row → `/onboarding`; else `/`.
   f. Start background services: autosave flush on `visibilitychange`/`pagehide`; backup scheduler check (daily auto backup, keep 7, reminder); error reporting hooks (`window.onerror`, `unhandledrejection` → `errorLogRepo`).
3. Capacitor `App` listeners: `appStateChange` (lock after timeout, scheduler re-check), `backButton` (router back; at a root tab, minimize app).

## 4. Database

### 4.1 `Database` interface (`src/data/db/Database.ts`)

```ts
export interface RunResult { changes: number; lastId?: number }
export interface Database {
  readonly kind: 'sqljs' | 'capacitor'
  exec(sql: string): Promise<void>                                  // multiple statements, DDL
  run(sql: string, params?: SqlParam[]): Promise<RunResult>         // single write
  query<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>
  transaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T>  // nested calls not allowed
  getUserVersion(): Promise<number>
  setUserVersion(v: number): Promise<void>
  close(): Promise<void>
}
export type SqlParam = string | number | null | Uint8Array
export type Transaction = Pick<Database, 'run' | 'query' | 'exec'>
```

Rules: positional `?` params only; ISO strings for dates; INTEGER 0/1 for booleans; JSON in TEXT columns named `*_json`; `id TEXT PRIMARY KEY` using `crypto.randomUUID()` from `domain/ids.ts`; every row has `created_at`, `updated_at`.

Implementations:
- `SqlJsDatabase` (`sqljs.ts`): wraps a `sql.js` `Database`; used by Vitest and as an emergency web fallback. `transaction()` uses `BEGIN`/`COMMIT`/`ROLLBACK`.
- `CapacitorDatabase` (`capacitor.ts`): wraps `SQLiteDBConnection`. Connection: `new SQLiteConnection(CapacitorSQLite)`; `checkConnectionsConsistency()`; reuse if `isConnection(name, false)`; else `createConnection(name, encrypted, mode, 1, false)`; `open()`. Writes use `run(sql, values, false)` inside explicit `beginTransaction()/commitTransaction()`; single writes outside a transaction use `run(sql, values, true)`. On **web**, every write schedules `saveToStore(name)` (debounced 300 ms, flushed on `pagehide`). Database name: `seafarer`.
- Encryption (Android only, Phase 1 behind a settings toggle): `setEncryptionSecret(secret)` once, then reopen with `mode: 'encryption'` to encrypt an existing DB, afterwards `mode: 'secret'`. Marked "verify on device" in the summary; web ignores it.

### 4.2 Migrations (`src/data/db/migrations/`)

`PRAGMA user_version` holds the schema version. `migrate(db)` runs each `Migration { version, name, up: (tx) => Promise<void> }` with `version > current`, in order, each in its own transaction, then sets `user_version`. Migrations are append-only; never edit a shipped migration. Tests: fresh DB reaches latest; running twice is a no-op; each migration runs from the previous version (upgrade path test).

### 4.3 Schema v1

```sql
CREATE TABLE person (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL DEFAULT '',
  rank TEXT NOT NULL DEFAULT '',            -- free text, e.g. "Third Officer"
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE ship (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  imo TEXT, call_sign TEXT, flag TEXT, ship_type TEXT, mmsi TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE ship_assignment (                 -- one contract
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  ship_id TEXT NOT NULL REFERENCES ship(id) ON DELETE CASCADE,
  rank TEXT NOT NULL DEFAULT '',
  sign_on_date TEXT,                           -- YYYY-MM-DD
  contract_months INTEGER,
  planned_sign_off_date TEXT,                  -- YYYY-MM-DD (derived when sign_on + months known, editable)
  sign_off_date TEXT,                          -- actual
  is_current INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE watch_schedule (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES ship_assignment(id) ON DELETE CASCADE,
  pattern TEXT NOT NULL,                       -- '4-8' | '8-12' | '12-4' | 'custom' | 'none'
  blocks_json TEXT NOT NULL,                   -- [{"startMin":480,"endMin":720},{"startMin":1200,"endMin":1440}]
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE app_setting (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE error_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL, level TEXT NOT NULL,        -- 'error' | 'warn' | 'info'
  source TEXT, message TEXT NOT NULL, stack TEXT, context_json TEXT
);
CREATE TABLE backup_log (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL, kind TEXT NOT NULL,         -- 'auto' | 'manual' | 'pre-restore' | 'restore'
  file_name TEXT, size_bytes INTEGER, encrypted INTEGER NOT NULL DEFAULT 0,
  ok INTEGER NOT NULL DEFAULT 1, message TEXT
);
CREATE TABLE attachment (                      -- files live outside the DB; metadata here
  id TEXT PRIMARY KEY,
  owner_table TEXT NOT NULL, owner_id TEXT NOT NULL, kind TEXT NOT NULL,
  file_name TEXT NOT NULL, mime TEXT NOT NULL, size_bytes INTEGER, sha256 TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_assignment_person ON ship_assignment(person_id);
CREATE INDEX idx_assignment_current ON ship_assignment(is_current);
CREATE INDEX idx_attachment_owner ON attachment(owner_table, owner_id);
```
`PRAGMA foreign_keys = ON` at open. Later phases add tables (certificates, LSA items, tasks, …) by new migrations.

### 4.4 Repositories (`src/data/repositories/`)

Plain async functions over `Database` (or a small class per table), typed with `domain/types.ts`. Naming: `list*`, `get*`, `create*`, `update*` (partial patch + `updated_at`), `delete*`. `settingsRepo` stores JSON by key with typed accessors from `domain/settings.ts` (`SETTINGS` defaults; `getSetting(key)`, `setSetting(key, value)`).

Settings keys (all JSON): `theme` ('day'|'dark'|'night'|'auto'), `language` ('en'|'fil'), `units` ({ distance:'nm', depth:'m', speed:'kn', temperature:'C', pressure:'hPa' }), `time` ({ display:'utc'|'zone', zoneOffsetMinutes:number, use24h:true }), `alerts` ({ monthsBefore:[6,3,1], onDay:true }), `backup` ({ autoDaily:true, keep:7, reminderDays:7, lastAutoAt?:string, lastReminderAt?:string }), `security` ({ appLock:false, meLock:false, biometric:false, autoLockMinutes:5, dbEncrypted:false }), `onboarding` ({ completedAt?:string, draft?:object }), `device` ({ id:string, name:string, role:'main'|'secondary' }).

## 5. Status language (`src/domain/status.ts`)

```ts
export type StatusKind = 'ok' | 'due' | 'overdue' | 'info' | 'neutral'
export function expiryStatus(expires: string | null, today: string, windows: { monthsBefore: number[] }): { kind: StatusKind; daysLeft: number | null }
```
`ok` (beyond the largest window), `due` (inside the window), `overdue` (expired, daysLeft < 0). Boundary rules: the expiry day itself is `due` with daysLeft 0; the day after is `overdue`. Every UI status uses `<StatusChip kind label />` which always renders icon + text. Night-red theme encodes kinds by brightness tier, never hue.

## 6. Theme and layout

- `data-theme` on `<html>`: `day | dark | night`. `ThemeProvider` exposes `theme`, `setTheme`, `cycleTheme()` (day → dark → night → day). The TopBar has a one-tap theme button (icon shows current theme; `aria-label` includes the next theme). Changing theme also updates `<meta name="theme-color">` and, on Android, `StatusBar` style. `auto` follows `prefers-color-scheme` between day and dark only.
- Window classes (`src/lib/layout.ts`): `compact` < 600, `medium` 600–839, `expanded` 840–1199, `large` ≥ 1200 (CSS px = dp). Hook `useWindowClass()`; CSS also exposes `--window-class`.
- Shell: compact → `TopBar` + content + `BottomNav` (5 tabs, 80 dp incl. inset); medium → `NavRail` (72 dp, icon + label) + content; expanded/large → `NavRail` + content with up to three panels. `PanelLayout` takes `list`, `detail`, `tool` nodes and renders 1/2/3 by class; on compact the route decides which single panel shows.
- Safe areas via `env(safe-area-inset-*)`; `viewport-fit=cover`. Touch targets ≥ 48×48 dp with ≥ 8 dp gaps (`min-h-12 min-w-12`).

## 7. Autosave (`src/data/autosave/`)

`useAutosave<T>({ value, save, delay = 400 })` debounces per field, reports `status: 'idle'|'saving'|'saved'|'error'`, flushes on blur, unmount, `visibilitychange` (hidden) and `pagehide`; `AutosaveIndicator` shows the status with an icon and text ("Saved", "Saving…", "Not saved – retry"). Multi-step flows persist drafts with `drafts.ts` into `app_setting` (`onboarding.draft`).

## 8. Backup and restore (`src/data/backup/`)

File: `<app>-backup-YYYYMMDD-HHmmss.seabak`. Container = ZIP (fflate) with:
- `manifest.json`: `{ format: 'seafarer-assistant-backup', formatVersion: 1, appVersion, schemaVersion, createdAt, device: {id, name}, counts: { person: n, ship: n, … }, attachments: n, dataSha256 }`
- `data.json`: `{ schemaVersion, tables: { person: Row[], ship: Row[], ship_assignment: Row[], watch_schedule: Row[], app_setting: Row[], attachment: Row[] } }` (error_log and backup_log are not included)
- `attachments/<id>`: binary files.

Encryption (optional password): the whole ZIP is encrypted with AES-256-GCM; key from PBKDF2-SHA-256 (600 000 iterations, 16-byte salt); file layout `"SEABAK1" | salt(16) | iv(12) | ciphertext`. Unencrypted files start with the ZIP magic `PK`.

Export: `createBackup({ kind, password? })` → bytes + manifest; `storeBackup()` writes to `Directory.Documents/SeafarerAssistant/Backups/` on Android (visible in the Files app for copying to USB-C) and to IndexedDB + optional download on web; keeps the newest 7 (per `backup.keep`); logs to `backup_log`. Share via `@capacitor/share`.

Restore: `inspectBackup(bytes, password?)` → manifest + preview (person name, ships, counts, created date, app/schema versions, integrity OK?) **without touching data**; `restoreBackup()` first writes a `pre-restore` backup, then in one transaction deletes all rows from the included tables and inserts the backup rows by **column intersection** (unknown columns ignored, missing columns take defaults), then re-runs `migrate()`, then reloads settings/theme/i18n. Backups from a newer `schemaVersion` than the app are refused with a clear message. Attachments are written to the attachment store.

Scheduler: on boot and on resume, if `backup.autoDaily` and `lastAutoAt` older than 24 h → create an `auto` backup silently (toast on failure). If `lastReminderAt` older than `reminderDays` → show a non-blocking reminder card on the Dashboard ("Copy a backup to a USB-C drive or laptop").

## 9. Security (`src/data/security/`, `src/features/lock/`)

- PIN: 4–8 digits; stored as `PBKDF2-SHA-256(pin, salt, 310 000)` hex + salt in `@capacitor/preferences` under `sa.pin`; never in the DB or backups. `setPin`, `verifyPin`, `clearPin`; 5 failed attempts → 30 s cool-down (in-memory).
- Lock scopes: `app` (whole app) and `me` (Me section). `lockStore` (zustand): `{ locked: Set<Scope>, lock(scope), unlock(scope) }`; `AppShell` renders `<LockScreen scope="app"/>` over everything when `app` is locked; routes under `/me` render `<LockScreen scope="me"/>` when `me` is locked. Auto-lock after `security.autoLockMinutes` in background (App `appStateChange`).
- Biometric: `checkBiometry()` on mount and on resume; if `isAvailable` and `security.biometric`, the lock screen offers "Use fingerprint" (`authenticate({ reason, allowDeviceCredential: false, androidTitle, androidBiometryStrength: 'weak' })`). PIN always remains as fallback.
- Masking: `maskSensitive(value, visible = 4)` in `lib/format.ts` for bank details (Phase 2 uses it).

## 10. Error logging (`src/data/platform/errorReporting.ts`)

`reportError(err, context)` writes to `error_log` (max 500 rows, oldest pruned) and `console.error`. Installed on `window.onerror`, `unhandledrejection`, and React `ErrorBoundary`. Settings → "Error log" lists entries with copy-to-clipboard and clear. Nothing is ever sent anywhere.

## 11. i18n rules

- All UI text via `t('feature.key')`. No literal UI strings in components (tests may grep for `>[A-Z][a-z]+ ` to catch leaks).
- Keys live in `src/i18n/locales/en/<feature>.json` (one flat or shallow-nested object per feature; file name = feature). Filipino files mirror a subset; fallback is `en`.
- Numerals (bearings, times, positions, counts in readouts) use the numeral class `font-numeral tabular-nums`.

## 12. Definition of done for any screen (Phase 1)

1. Tokens only (no raw hex/px colours in components); works in Day, Dark and Night-red.
2. All controls ≥ 48 dp, labelled, keyboard reachable, visible focus ring.
3. Status shown with icon + text + colour.
4. Empty, loading, error states designed (no bare "nothing here").
5. Compact (phone portrait/landscape) and expanded (tablet) layouts verified.
6. Strings in i18n files; dates/numbers formatted through `lib/dates.ts` / `lib/format.ts`.
7. Unit tests for logic; no network calls; `npm run typecheck` and `npm test` pass.
