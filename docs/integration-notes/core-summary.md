# Core modules: integration summary

This covers the four core modules (data, backup, security/platform/i18n/lib, tooling) after
the integration pass. `docs/architecture.md` has been updated where the build deliberately
differs from the first draft, so UI modules should read it as the contract. The per-module
notes (`data.md`, `backup.md`, `security.md`, `tooling.md`) have the full detail.

Gates at the end of the pass: `npm run typecheck` OK, `npm run lint` (whole repo) OK,
`npm test` 57 files / 619 tests OK (also run with shuffled order using 4 seeds), `npm run build` OK,
`node scripts/offline-check.mjs --static` OK, `npm run test:scripts` 39/39, `npm run check:android` OK.

## 1. Data (`src/domain`, `src/data/db`, `src/data/repositories`, `errorReporting.ts`)

Tests: 28 files / 216 tests (includes `src/test`).

| Export | What it does |
|---|---|
| `newId()`, `nowIso()` (`@/domain/ids`) | The one UUID and clock helper. `@/lib/dates` re-exports the same `nowIso`. |
| `SETTINGS`, `settingSchemas`, `repairSetting`, `validateSetting` (`@/domain/settings`) | The only place setting defaults live, plus zod schemas. |
| `expiryStatus(expires, today, { monthsBefore })` (`@/domain/status`) | ok / due / overdue with `daysLeft`; the expiry day is `due` with 0. |
| `schemas.ts`, `types.ts`, `ymd.ts`, `errors.ts`, `json.ts` | Row schemas (also used by backup restore), domain types, `YYYY-MM-DD` helpers, `AppError`/`DatabaseError`/`ValidationError`, safe JSON. |
| `openDatabase({ name?, encrypted?, mode?, backend? })` (`@/data/db/open`) | Capacitor SQLite (native or jeep-sqlite) or the sql.js fallback; foreign keys on; migrates. |
| `Database`, `Transaction`, `SqlParam`, `RunResult` | The §4.1 interface. Calls run one at a time (FIFO); inside `transaction(fn)` use only `tx`. |
| `migrate`, `MIGRATIONS`, `LATEST_SCHEMA_VERSION` | Append-only migrations through `PRAGMA user_version`. |
| `personsRepo`, `shipsRepo`, `assignmentsRepo`, `watchSchedulesRepo`, `settingsRepo`, `errorLogRepo`, `backupLogRepo`, `attachmentsRepo` (`@/data/repositories`) | Plain functions `(db \| tx, …)` returning camelCase objects. `getAllSettings(db)` never throws. |
| `reportError` / `reportWarning` / `reportInfo`, `setErrorSink(db)`, `installGlobalErrorHandlers()` | Local-only error log (500 rows), queue before the DB is open, secrets redacted. |
| `makeTestDb()`, `seedPerson/Ship/Assignment`, `TEST_TODAY` (`@/test/utils`) | In-memory migrated sql.js DB for tests. |

Known gaps: `ISO_DATETIME_PATTERN` checks shape only (month 13 passes); the redaction rule also
hides keys that start with `pin` such as `pinned` (harmless over-redaction).

## 2. Backup and autosave (`src/data/backup`, `src/data/autosave`, `files.ts`)

Tests: 12 files / 139 tests.

| Export | What it does |
|---|---|
| `createBackupService(db, deps?)` (`@/data/backup`) | `backupNow`, `listBackups`, `readBackup`, `deleteBackup`, `share`, `download`, `importFromFile`, `inspect`, `restoreFrom`, `runScheduler`, `acknowledgeReminder`. |
| `createBackup`, `inspectBackup`, `restoreBackup` | Lower-level export / read-only inspection / one-transaction restore by column intersection. |
| `encryptBytes` / `decryptBytes`, `sha256Hex` (crypto.ts) | AES-256-GCM, PBKDF2-SHA-256 600 000, `SEABAK1` header, NFC passwords. |
| `createBackupStore()`, `AndroidBackupStore`, `WebBackupStore`, `MemoryBackupStore` | Documents/SeafarerAssistant/Backups on Android, IndexedDB on web. |
| `BackupError` (`code`) | Stable codes for i18n. `restore-failed` + `details.restored` = data replaced, migrate failed. |
| `DEVICE_LOCAL_SETTING_KEYS` | `device` and `security` are never taken from a backup. |
| `useAutosave({ value, save, delay?, equals? })` | `{ status, error, flush, retry }`; flushes on blur, hide, pagehide and unmount. |
| `saveDraft` / `loadDraft` / `clearDraft` | Drafts in `app_setting` as `draft.<key>` (onboarding uses `onboarding`). |
| `toBytes`, `toBase64`, `fromBase64`, `readFileBytes`, `ensureDir` (`@/data/platform/files`) | The one binary/base64 helper set (the PIN store now uses it too). |

Known gaps: no attachment file store yet (Phase 1 has no attachments; pass `readAttachment` /
`writeAttachment` when one exists); the web file input never settles on old WebViews that do not
fire `cancel`; `WebBackupStore.list()` loads every backup's bytes; a whitelisted table missing
from an old backup is emptied on restore (by design); pruning counts manual and pre-restore
backups too.

## 3. Security, platform, i18n, lib

Tests: 14 files / 214 tests, plus `initPlatform` 1 file / 7 tests.

| Export | What it does |
|---|---|
| `initPlatform()` (`@/data/platform/initPlatform`, new in this pass) | Boot step 2a: jeep-sqlite element + `initWebStore()` on web; returns `{ platform, backend }` for `openDatabase({ backend })`. Never throws. |
| `isNative`, `platform`, `isAndroid`, `appVersion`, `deviceInfo` (`@/data/platform/capacitor`) | Platform facts; web version now comes from `package.json` through the Vite `define`. |
| `haptics`, `setHapticsEnabled` | No-op on web, never throws. |
| `ensureNotificationPermission`, `scheduleBackupReminder`, `cancelBackupReminder` | Lazy permission, inexact reminder, small icon `ic_stat_notify`. |
| `hasPin`, `setPin`, `verifyPin`, `clearPin`, `isValidPin`, `createAttemptGuard` (`@/data/security`) | PIN in Preferences `sa.pin` (base64 PBKDF2, 310 000), 5 tries then 30 s. |
| `useLockStore` / `lockStore`, `selectLocked`, `computeScopesToLock`, `shouldLockAfterBackground` | Lock state `Record<'app'\|'me', boolean>` and auto-lock rules. |
| `getBiometricAvailability`, `authenticateBiometric` | Never throws; returns codes for i18n. |
| `dbEncryption`, `DB_ENCRYPTION_VERIFIED_ON_DEVICE = false` | SQLCipher secret handling; the toggle stays hidden. |
| `initI18n`, `changeLanguage`, `useT`, `currentLanguage` (`@/i18n`) | Namespaces = file names, mirrored into `common` for `t('feature.key')`. |
| `lib/dates`, `lib/format`, `lib/text`, `lib/layout` | Display formatting (`formatYmd`, `formatIsoTime`, positions, bearings, `maskSensitive`), `slugify`, `useWindowClass`. |

Known gaps: a corrupt `sa.pin` fails open (documented decision); changing the database
encryption secret needs the old secret, which the app does not keep (see owner questions);
`appVersion()` on web was `0.0.0` until this pass (fixed).

## 4. Tooling (`scripts`, `android`, `.github`, `capacitor.config.ts`)

Tests: `npm run test:scripts` 39 tests (node:test).

- `scripts/screenshots.mjs` (routes from `scripts/screenshot-routes.json`, `--theme`, `--set`,
  `--port`), `scripts/offline-check.mjs` (`--static`, `--dynamic`), both through
  `scripts/lib/preview-server.mjs`, which owns its vite process and fails fast on a busy port.
- `scripts/make-icons.mjs`, `scripts/check-android-resources.mjs` (min/compile/target SDK 26/36/36,
  monochrome notification icon).
- CI (`.github/workflows/android.yml`) runs typecheck, lint, tests, script tests, build,
  offline check and the APK build.
- ESLint now also lints the `.mjs` scripts and root JS config (integration change).

Known gaps: Gradle has not been run here (no Android SDK); the StatusBar overlay settings are
harmless no-ops on Android 15+.

## 5. Verify on device

1. **SQLite on Android**: connection reuse after an app restart, transactions, `PRAGMA user_version` inside `beginTransaction`, and a BLOB round trip over the bridge.
2. **SQLite encryption** (SQLCipher `encryption` → `secret` flow). Keep the toggle hidden until done.
3. **Filesystem Documents path**: backups appear in Files → Documents → SeafarerAssistant → Backups on Android 11+ (API 30+) and can be copied to a USB-C drive. If the write fails, see `backup.md` request 2.
4. **Share sheet** opens with the `.seabak` file (relies on the `cache-path` entry in `file_paths.xml`).
5. **Biometric prompt**: weak biometrics, cancel and lockout codes, and the PIN fallback.
6. **Notifications permission**: the Android 13+ prompt is lazy; the reminder shows the `ic_stat_notify` icon and needs no exact-alarm permission.
7. **PBKDF2 timing** (600 000 for backups, 310 000 for the PIN) on a mid-range phone's WebView.
8. **Web build**: jeep-sqlite starts (`initPlatform` returns `backend: 'auto'`) and a reload keeps data.
9. **Edge-to-edge**: safe-area insets with `SystemBars.insetsHandling: 'css'` on Android 15/16 and older versions.

## 6. Integration changes made in this pass

- `src/test/setup.ts`: `window` guard, so `// @vitest-environment node` suites work (backup request 1).
- `vite.config.ts`: `VITE_APP_VERSION` / `VITE_APP_BUILD` defined from `package.json` / `GITHUB_SHA` (security request 1.1); verified in a build that `appVersion()` reads `0.1.0`.
- `src/data/platform/initPlatform.ts` (new, with tests) and `openDatabase({ backend })`: boot step 2a was promised by §3 and the data notes but did not exist.
- `src/data/db/open.test.ts`: loads sql.js from node_modules in `beforeAll`, so the file no longer fails when its tests run in another order (found with `--sequence.shuffle`).
- One helper per job: `lib/dates` `nowIso` re-exports `domain/ids`; `lib/dates` date arithmetic delegates to `domain/ymd`; `platform/capacitor` uses `newId()`; `security/pin` uses the `platform/files` base64 helpers; `backup/storage` and `db/open` use `nowIso()`; `db/open` reports an unreadable stored image through `reportWarning` instead of `console.warn`.
- `eslint.config.js`: lints `scripts/**/*.{js,mjs}` and root JS files (tooling P3); fixed the 6 findings that surfaced (unused destructured arg, ANSI regex, page-side `document` global).
- `docs/architecture.md`: §2, §3, §4.1, §4.4, §7, §8, §9, §10, §11 updated to what was built, and a new §13 on shared helpers.
