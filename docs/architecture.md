# Seafarer Assistant — Architecture (Phase 1 contract)

This document is the contract between modules. Implementers build against it; integrators wire by it. Product truth lives in `PRODUCT.md`; visual decisions live in `DESIGN.md`; the owner's full brief is the plan file referenced in `docs/phase-1-summary.md`.

## 1. Stack and versions

| Concern | Choice | Notes |
|---|---|---|
| UI | React 19, TypeScript 5.9 (strict), Vite 7 | `@/` alias → `src/` |
| Styling | Tailwind CSS 4 via `@tailwindcss/vite`; tokens in `src/design/tokens.css` (one light look, one `@theme` block) | No hard-coded colours in components; use semantic tokens only |
| Animation | `motion` (Framer Motion successor): `import { motion, AnimatePresence } from 'motion/react'` | Durations/easings from `src/design/motion.ts`; honour `prefers-reduced-motion` |
| Icons | `lucide-react`, re-exported from `src/design/icons.ts` | One stroke weight; decorative icons `aria-hidden`; icon-only buttons need `aria-label` |
| Routing | `react-router` 7 (`createBrowserRouter`, `RouterProvider`) | Routes assembled in `src/app/router.tsx` from each feature's `routes.tsx` |
| State | React state + `zustand` stores for cross-cutting state (lock, toasts, layout) | Persistent data always goes through repositories, never only in stores |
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
  main.tsx                 entry; renders <App/>
  app/                     [shell module] App, providers, boot sequence, router, adaptive shell
    App.tsx  boot.ts  router.tsx
    providers/  (AppProviders, DbProvider, SettingsProvider)
    shell/      (AppShell, TopBar, BottomNav, Sidebar, PanelLayout, QuickAddButton, BackHandler)
  design/                  [ui-kit module] tokens.css, fonts.css, icons.ts, motion.ts, components/*
  domain/                  [data module] types.ts, schemas.ts, status.ts, ids.ts, settings.ts (keys + defaults)
  data/
    db/                    [data module] Database interface, sqljs + capacitor implementations, migrations, open()
    repositories/          [data module] persons, ships, assignments, watchSchedules, settings, errorLog, backupLog, attachments
    autosave/              [backup module] useAutosave, drafts
    backup/                [backup module] format, export, import, crypto, storage, scheduler
    security/              [security module] pin, lock store, biometric, dbEncryption
    platform/              [integrator] initPlatform.ts (boot step 2a), capacitor.ts (isNative, platform, appVersion, deviceInfo), haptics.ts, files.ts, notifications.ts, errorReporting.ts
  features/
    onboarding/            [onboarding module]
    dashboard/             [home module]
    ship/                  [home module] ship particulars (basic) + Ship tab
    me/                    [home module] profile basics + Me tab
    planner/  navigation/  [home module] tab landing screens with designed empty states ("built in a later phase")
    backup/                [backup module] Backup & Restore screens
    lock/                  [security module] lock screen (PIN pad, biometric), security settings section
    settings/              [settings module] Settings hub: language, units, time, vibration, alerts, ship profile link, backup link, security link, error log, about/privacy
    dev/                   [ui-kit module] /dev/kit component gallery (all states) used for screenshots and reviews
  i18n/                    index.ts + locales/en/*.json + locales/fil/*.json (one file per feature)
  lib/                     layout.ts (window classes), dates.ts, format.ts, text.ts
  test/                    setup.ts, utils.ts (makeTestDb, seedPerson/Ship/Assignment, TEST_TODAY); renderWithProviders is added by the shell module once providers exist
e2e/                       Playwright specs
scripts/                   screenshots.mjs, offline-check.mjs, make-icons.mjs
android/                   Capacitor Android project (generated, then configured)
assets/                    icon/splash sources for @capacitor/assets
docs/                      architecture.md, screenshots/, phase summaries, integration-notes/
```

Ownership rule for parallel work: a module edits only its own directories plus its own `src/i18n/locales/*/<feature>.json` and its own `features/<x>/routes.tsx`. If a module needs a change in a shared file (router, providers, types, tokens), it writes the request to `docs/integration-notes/<module>.md` and the integrator applies it.

## 3. Boot sequence (`src/app/boot.ts`)

1. `main.tsx` imports `design/fonts.css`, `design/tokens.css`, `app/app.css` before rendering, so there is no flash. There is one light look and nothing to read first.
2. `<App/>` renders `<BootGate/>`: a token-coloured splash (no spinner for the first 300 ms) while `boot()` runs:
   a. `const { backend } = await initPlatform()` (`@/data/platform/initPlatform`): on web it defines the `jeep-sqlite` custom element (loaded on demand from `jeep-sqlite/loader`), appends one `<jeep-sqlite autoSave="false">`, waits for it and calls `CapacitorSQLite.initWebStore()`. Idempotent, never throws. If the web store cannot start it reports the error and returns `backend: 'sqljs'`.
   b. `openDatabase({ backend })` (`@/data/db/open`) → `PRAGMA foreign_keys = ON` → `migrate()` → `Database`. With `backend: 'sqljs'` the web build uses the sql.js fallback (image in IndexedDB) instead of a half-started jeep-sqlite. Then `setErrorSink(db)` and `installGlobalErrorHandlers()` (§10).
   c. Load settings (`settingsRepo.getAll(db)` = `getAllSettings(db)`; never throws, invalid values are repaired or defaulted), `await initI18n(settings.language)`. A `theme` row or `localStorage['sa.theme']` left by an older version is ignored.
   d. Security: `if (await hasPin()) lockStore.getState().lockAll(computeScopesToLock(settings.security))`.
   e. Decide start route: no `person` row → `/onboarding`; else `/`.
   f. Start background services: autosave flush on `visibilitychange`/`pagehide` (built into `useAutosave`); `createBackupService(db).runScheduler()` (daily auto backup, keep 7, reminder; toast when `autoBackup === 'failed'`, Dashboard card when `showReminder`).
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
  transaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T>  // inside fn use only tx
  getUserVersion(): Promise<number>
  setUserVersion(v: number): Promise<void>
  close(): Promise<void>
}
export type SqlParam = string | number | null | Uint8Array
export type Transaction = Pick<Database, 'run' | 'query' | 'exec'>
```

Concurrency (as built): each connection runs one operation at a time, in call order (FIFO `OperationLock`, `src/data/db/opLock.ts`). While a `transaction(fn)` is open, other callers' `run`/`query`/`exec`/`transaction` wait for it; they never join or fail because of it. Inside `fn` use only the `tx` argument: a call through `db` from inside `fn` waits on itself and fails after `lockTimeoutMs` (default 10 s) with a `DatabaseError` saying "use the tx argument". A failing `COMMIT` is wrapped as `DatabaseError` and rolled back. `reportError()` inside a transaction is written after it ends.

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
`PRAGMA foreign_keys = ON` at open. Later phases add tables by new migrations: v2 the Me register (certificates, sea service, …), v3 the Phase 3 ship register, and v4 drops that register again (the owner removed the Phase 3 ship features on 14 Dec 2026; `004_remove_ship_register.ts` also deletes their attachment rows and their settings). The Ship tab keeps the particulars (`ship`, with GRT and kW from v2) and the contracts. v7 adds `rest_day` (hours of rest, `docs/rest-hours.md`): one row per person, date and ship's time, with the work blocks as JSON and `confirmed_at`. v8 adds the exam study (`docs/exam-study.md`): `study_question` (the officer's own questions only; the app's bank is code), `study_progress` (one row per person and question: step, due date, counts, hidden) and `study_answer` (one row per answer, for the charts). v9 adds `study_exam` (mock exams): one row per paper with its questions, picks and marks as JSON; `finished_at` is null while it runs, and a partial unique index allows one running paper per person. v10 adds `colregs_answer` (the COLREGs picture quiz, `docs/colregs.md`): one row per answer, with the topic, the item asked and whether it was right.

### 4.4 Repositories (`src/data/repositories/`)

Plain async functions whose first parameter is a `Database` or a `Transaction` (`Executor`), typed with `domain/types.ts`, returning camelCase objects; re-exported from `@/data/repositories` and grouped as `personsRepo`, `shipsRepo`, `assignmentsRepo`, `watchSchedulesRepo`, `settingsRepo`, `errorLogRepo`, `backupLogRepo`, `attachmentsRepo`. No SQL outside `src/data/`. Naming: `list*`, `get*`, `create*`, `update*` (partial patch + `updated_at`), `delete*`. `settingsRepo` stores JSON by key with typed accessors from `domain/settings.ts` (`SETTINGS` defaults are the only place defaults live; `getAllSettings(db)`, `getSetting(db, key)`, `setSetting(db, key, value)` (zod-validated, throws `ValidationError`), `setManySettings`, `patchSetting`, `resetSetting`, `ensureDeviceSetting`). Deleting a person, ship or contract runs in one transaction and also removes the attachment metadata of rows the foreign keys cascade away. Attachment ids must match `[A-Za-z0-9_-]{1,64}` (they are file names).

Settings keys (all JSON): `language` ('en'|'fil'), `units` ({ distance:'nm', depth:'m', speed:'kn', temperature:'C', pressure:'hPa' }), `time` ({ display:'utc'|'zone', zoneOffsetMinutes:number, use24h:true }), `alerts` ({ monthsBefore:[6,3,1], onDay:true }), `backup` ({ autoDaily:true, keep:7, reminderDays:7, lastAutoAt?:string, lastReminderAt?:string }), `security` ({ appLock:false, meLock:false, biometric:false, autoLockMinutes:5, dbEncrypted:false }), `onboarding` ({ completedAt?:string, draft?:object }), `device` ({ id:string, name:string, role:'main'|'secondary' }).

## 5. Status language (`src/domain/status.ts`)

```ts
export type StatusKind = 'ok' | 'due' | 'overdue' | 'info' | 'neutral'
export function expiryStatus(expires: string | null, today: string, windows: { monthsBefore: number[] }): { kind: StatusKind; daysLeft: number | null }
```
`ok` (beyond the largest window), `due` (inside the window), `overdue` (expired, daysLeft < 0). Boundary rules: the expiry day itself is `due` with daysLeft 0; the day after is `overdue`. Every UI status uses `<StatusChip kind label />` which always renders icon + text.

## 6. Look and layout

- One look, always light and blue (owner's decision, 24 Dec 2026): no `data-theme`, no provider, no switch. `color-scheme: light` in the tokens, a light Android theme with no `values-night`, and a dark-icon status bar. `DESIGN.md` is the spec.
- Window classes (`src/lib/layout.ts`): `compact` < 600, `medium` 600–839, `expanded` 840–1199, `large` ≥ 1200 (CSS px = dp). Hook `useWindowClass()`; CSS also exposes `--window-class`.
- Shell: compact → `TopBar` + content + `BottomNav` on the five main screens (68 dp plus the inset, raised Navigation button in the middle); medium and up → `Sidebar` + content, full (232 dp) from 960 × 600 and narrow (76 dp) below. `PanelLayout` takes `list`, `detail`, `tool` nodes and renders 1/2/3 by `PANEL_FIT` (two from 800 dp, three from 1400 dp); on compact the route decides which single panel shows.
- Safe areas via `env(safe-area-inset-*)`; `viewport-fit=cover`. Touch targets ≥ 48×48 dp with ≥ 8 dp gaps (`min-h-12 min-w-12`).

## 7. Autosave (`src/data/autosave/`)

`useAutosave<T>({ value, save, delay = 400, equals? })` → `{ status, error, flush, retry }`; debounces per field, reports `status: 'idle'|'saving'|'saved'|'error'`, flushes on blur, unmount, `visibilitychange` (hidden) and `pagehide`; `AutosaveIndicator` shows the status with an icon and text ("Saved", "Saving…", "Not saved – retry"). Multi-step flows persist drafts with `drafts.ts` (`saveDraft(db, key, obj)`, `loadDraft(db, key, schema?)`, `clearDraft(db, key)`) into `app_setting` rows named `draft.<key>`; onboarding uses the key `onboarding` (row `draft.onboarding`), not the typed `onboarding` setting. Drafts are included in backups.

## 8. Backup and restore (`src/data/backup/`)

File: `<app>-backup-YYYYMMDD-HHmmss.seabak`. Container = ZIP (fflate) with:
- `manifest.json`: `{ format: 'seafarer-assistant-backup', formatVersion: 1, appVersion, schemaVersion, createdAt, device: {id, name}, counts: { person: n, ship: n, … }, attachments: n, dataSha256 }`
- `data.json`: `{ schemaVersion, tables: { person: Row[], ship: Row[], ship_assignment: Row[], watch_schedule: Row[], app_setting: Row[], attachment: Row[] } }` (error_log and backup_log are not included)
- `attachments/<id>`: binary files.

Encryption (optional password): the whole ZIP is encrypted with AES-256-GCM; key from PBKDF2-SHA-256 (600 000 iterations, 16-byte salt); file layout `"SEABAK1" | salt(16) | iv(12) | ciphertext`. Unencrypted files start with the ZIP magic `PK`.

Service (as built): `createBackupService(db, deps?)` from `@/data/backup` → `backupNow({ password? })`, `listBackups()`, `readBackup(name)`, `deleteBackup(name)`, `share(name)`, `download(name)`, `importFromFile()` (`null` = cancelled), `inspect(bytes, password?)`, `restoreFrom(bytes, { password, fileName? })`, `runScheduler()`, `acknowledgeReminder()`. Errors are `BackupError` with a stable `code` (`not-a-backup | password-required | wrong-password | corrupt | integrity | newer-schema | invalid-row | restore-failed | storage | invalid-name`) that the UI maps to i18n text; `inspect` reports integrity `problems` as stable codes too. Passwords are NFC-normalised before PBKDF2.

Export: `createBackup(db, { kind, password? })` → bytes + manifest; the `BackupStore` (`createBackupStore()`) writes to `Directory.Documents/SeafarerAssistant/Backups/` on Android (visible in the Files app for copying to USB-C) and to IndexedDB + optional download on web; keeps the newest 7 (per `backup.keep`); logs to `backup_log`. Share via `@capacitor/share`.

Restore: `inspectBackup(bytes, password?)` → manifest + preview (person name, ships, counts, created date, app/schema versions, integrity OK?) **without touching data**; `restoreBackup()` first writes a `pre-restore` backup, then in one transaction deletes all rows from the included tables and inserts the backup rows by **column intersection** (unknown columns ignored, missing columns take defaults), then re-runs `migrate()`. Only the tables the app has now are read: a backup made by the Phase 3 build (schema v3) restores without its ship-register tables, without the attachment rows they owned and without the `shipAlerts` / `checklists` settings and checklist drafts (`isRetiredRow`), as migration 4 would leave it. The caller then reloads settings/i18n (simplest: `location.reload()`). The `device` and `security` settings are device-local (`DEVICE_LOCAL_SETTING_KEYS`): this phone's rows are kept and the backup's are ignored, because the PIN, biometrics and database encryption state never travel in a backup. `BackupError('restore-failed')` with `details.restored === true` means the data was replaced but the follow-up `migrate()` failed (the pre-restore backup is the way back). Backups from a newer `schemaVersion` than the app are refused with a clear message. Attachments are written to the attachment store.

Scheduler: on boot and on resume, if `backup.autoDaily` and `lastAutoAt` older than 24 h → create an `auto` backup silently (toast on failure). If `lastReminderAt` older than `reminderDays` → show a non-blocking reminder card on the Dashboard ("Copy a backup to a USB-C drive or laptop").

## 9. Security (`src/data/security/`, `src/features/lock/`)

- PIN: 4–8 digits (`isValidPin`); stored as JSON `{ v: 1, saltB64, hashB64, iterations }` = `PBKDF2-SHA-256(pin, salt, 310 000)` in **base64** in `@capacitor/preferences` under `sa.pin`; never in the DB or backups. `hasPin`, `setPin`, `verifyPin`, `clearPin` (they reject if Preferences fails; the lock screen catches and shows `errors.generic`). A corrupt record or one above `PIN_MAX_ITERATIONS` reads as no PIN (fails open). `createAttemptGuard()`: 5 failed attempts → 30 s cool-down (in memory, capped when the clock goes backwards).
- Lock scopes: `app` (whole app) and `me` (Me section). `lockStore` / `useLockStore` (zustand): `{ locked: Record<'app'|'me', boolean>, lock(scope), unlock(scope), lockAll(scopes) }` with `selectLocked(scope)`; `computeScopesToLock(settings.security)` and `shouldLockAfterBackground(hiddenAt, now, minutes)` in `autoLock.ts`; `AppShell` renders `<LockScreen scope="app"/>` over everything when `app` is locked; routes under `/me` render `<LockScreen scope="me"/>` when `me` is locked. Auto-lock after `security.autoLockMinutes` in background (App `appStateChange`).
- Biometric: `getBiometricAvailability()` on mount and on resume; if available and `security.biometric`, the lock screen offers "Use fingerprint" via `authenticateBiometric({ reason, title, subtitle, cancelTitle })` → `{ ok: true } | { ok: false, code, message, cancelled }` (never throws; map `code` to i18n, never show `message`). Device credentials are not offered; the app PIN always remains the fallback.
- Database encryption (`dbEncryption.ts`): Android only and not verified on a device; keep the settings toggle hidden while `DB_ENCRYPTION_VERIFIED_ON_DEVICE` is `false`.
- Masking: `maskSensitive(value, visible = 4)` in `lib/format.ts` for bank details (Phase 2 uses it).

## 10. Error logging (`src/data/platform/errorReporting.ts`)

`reportError(err, context)` / `reportWarning` / `reportInfo` write to `error_log` (max 500 rows, oldest pruned) and the console. Reports made before `setErrorSink(db)` are queued (newest 100). `installGlobalErrorHandlers()` hooks `window.onerror` and `unhandledrejection`; the React `ErrorBoundary` calls `reportError(err, { source: 'react' })`. Values under secret-looking context keys (`password`, `pin`, `secret`, `token`, `salt`, `iv`, …) are stored as `[redacted]`; identical reports within 1 s are dropped. Caught errors in app code go through these functions, never bare `console.*` (the only exception is the database save path itself, which cannot report into the database it failed to save). Settings → "Error log" lists entries with copy-to-clipboard and clear. Nothing is ever sent anywhere.

## 11. i18n rules

- All UI text via `t('feature.key')`. No literal UI strings in components (tests may grep for `>[A-Z][a-z]+ ` to catch leaks).
- Keys live in `src/i18n/locales/en/<feature>.json` (one flat or shallow-nested object per feature; file name = feature = namespace; write the keys directly, not wrapped in the feature name). Each feature file is also mirrored into the default `common` namespace under its file name, so both `useT('settings')` + `t('title')` and `t('settings.title')` work; `common`'s own top-level keys are never overwritten. Nothing to register: files are found with `import.meta.glob`. Filipino files mirror a subset; fallback is `en`. `initI18n(language)` is idempotent and safe to call concurrently; `changeLanguage(code)` returns the applied code.
- Numerals (bearings, times, positions, counts in readouts) use the numeral class `font-numeral tabular-nums`.

## 12. Definition of done for any screen (Phase 1)

1. Tokens only (no raw hex/px colours in components).
2. All controls ≥ 48 dp, labelled, keyboard reachable, visible focus ring.
3. Status shown with icon + text + colour.
4. Empty, loading, error states designed (no bare "nothing here").
5. Compact (phone portrait/landscape) and expanded (tablet) layouts verified.
6. Strings in i18n files; dates/numbers formatted through `lib/dates.ts` / `lib/format.ts`.
7. Unit tests for logic; no network calls; `npm run typecheck` and `npm test` pass.

## 13. Shared helpers (as built)

- One clock and id source: `nowIso()` and `newId()` from `@/domain/ids` (`@/lib/dates` re-exports the same `nowIso`). Do not call `new Date().toISOString()` or `crypto.randomUUID()` directly.
- Calendar arithmetic lives in `@/domain/ymd` (`parseYmd`, `isValidYmd`, `addDaysYmd`, `addMonthsYmd`, `diffDaysYmd(a, b)` = a − b). `@/lib/dates` wraps it for the UI (`daysBetweenYmd(a, b)` = b − a, `formatYmd(ymd, locale)` for display, `formatIsoTime`, zone offsets).
- "Today": `todayYmd(zoneOffsetMinutes)` from `@/lib/dates` gives the date at a UTC offset (pass the `time` setting's offset for ship's date, 0 for UTC); `todayYmd(now, zone)` from `@/domain/ymd` gives the device-local or UTC date. Status chips should use one rule app-wide (see the open owner question in `docs/integration-notes/core-summary.md`).
- Bytes and base64: `@/data/platform/files` (`toBytes`, `toBase64`, `fromBase64`). Platform facts: `@/data/platform/capacitor`.
- Display formatting: `@/lib/format` (numerals, positions, bearings, `maskSensitive`), `@/lib/text` (IMO/MMSI/call-sign normalisation, `slugify`), `@/lib/layout` (`useWindowClass`, `panelsFor`).
