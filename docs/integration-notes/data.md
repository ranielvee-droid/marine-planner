# Data layer: integration notes

Owner paths: `src/domain/**`, `src/data/db/**`, `src/data/repositories/**`,
`src/data/platform/errorReporting.ts`, `src/test/utils.ts`.

## 1. How other modules use it

- **Open:** `openDatabase({ name = 'seafarer', encrypted = false })` from `@/data/db/open`. It uses
  `CapacitorDatabase` when `Capacitor.isNativePlatform()` or when the `jeep-sqlite` element is
  defined. Otherwise it falls back to sql.js, loading `/assets/sql-wasm.wasm` and keeping its
  image in IndexedDB (`sqljsIdb.ts`). It turns on `PRAGMA foreign_keys = ON` and then runs
  `migrate()`.
- **Boot (§3):** call `initPlatform()` (jeep-sqlite element + `initWebStore()`) BEFORE
  `openDatabase()`. If you don't, the web build silently uses the sql.js fallback.
- **Repositories:** these are plain functions whose first parameter is a `Database` or a
  `Transaction`. They are re-exported from `@/data/repositories`, and `*Repo` objects
  (`personsRepo`, `shipsRepo`, `assignmentsRepo`, `watchSchedulesRepo`, `settingsRepo`,
  `errorLogRepo`, `backupLogRepo`, `attachmentsRepo`) group them by table. Every repository
  returns camelCase objects.
- **Settings:** `getAllSettings(db)` returns a fully typed `Settings` object with defaults filled
  in. `getSetting`, `setSetting` (validated with zod, throws `ValidationError`), `setManySettings`
  and `patchSetting` cover single keys. If stored data is invalid, the reader repairs it or falls
  back to the default and logs a warning. Reading never throws.
- **Errors:** after the DB is open, call `setErrorSink(db)` and `installGlobalErrorHandlers()`.
  Reports made before that are queued (the newest 100 are kept). The React ErrorBoundary should
  call `reportError(err, { source: 'react' })`.
- **Tests:** `makeTestDb()` gives an in-memory, migrated sql.js database. `seedPerson`, `seedShip`
  and `seedAssignment` are in `@/test/utils`. Add `// @vitest-environment node` if jsdom gets in
  the way.

- **Transactions and concurrency:** each database connection runs one operation at a time,
  in call order. While a `transaction(fn)` is open, other `run`/`query`/`exec`/`transaction`
  calls wait for it to end instead of failing or becoming part of it. So two autosaves that
  land at the same moment both succeed, and a rolled-back transaction never takes an
  unrelated write with it. **Inside `fn`, use only the `tx` argument** (repository functions
  accept it as their first parameter). A call through `db` from inside `fn` waits for the
  transaction it is in, and fails after 10 s with a `DatabaseError` that says "use the tx
  argument". `reportError()` inside a transaction is safe: it is written after the
  transaction ends and is kept even if the transaction rolls back.

## 2. Requests to the integrator

None. No dependency, config or shared-file changes are needed.

## 3. Verify on device

- `CapacitorDatabase` has been tested only against a fake of the plugin's real `.d.ts`. Still to
  check on Android: connection reuse after an app restart, transactions, and the SQLCipher
  `encryption` → `secret` mode flow.
- On the web, `saveToStore` is debounced by 300 ms and flushed on `pagehide` and when
  `visibilitychange` reports hidden. Check in a browser that a reload keeps data.

- BLOB parameters are sent over the plugin bridge as plain byte arrays (`toValues`). Phase 1
  stores no BLOBs, but check a BLOB round trip on device before any later phase relies on it.

## 4. Behaviour notes

- Browser fallback only: if the IndexedDB image cannot be read as SQLite (truncated or
  tampered), `openDatabase()` keeps those bytes under `seafarer.unreadable-<ISO time>` in the
  same store, logs an error and starts with an empty, migrated database, so the app still
  starts. A database from a newer app version is refused (`AppError` code `unsupported`) and
  left as it is.
- Deleting a person or a ship also deletes the attachment metadata of the contracts and watch
  schedules that the foreign keys cascade away. The files themselves belong to the attachment
  store (backup module): remove them there.
- Attachment ids must match `[A-Za-z0-9_-]{1,64}` (`SAFE_ID_PATTERN`), because the id is the
  stored file name. Ids from a backup that do not match are refused with `ValidationError`.
- `reportError` context: values under secret-looking keys (`password`, `passphrase`, `pin`,
  `secret`, `token`, `salt`, `iv`, `credential`, …) are replaced with `[redacted]` at any
  depth before anything is stored or printed.

- `listShips` sorts in JS with `Intl.Collator` (base sensitivity, numeric), because SQLite
  `NOCASE` only folds ASCII. So "Ñandú" sorts between "Alpha" and "zulu".
- Error reporting drops an identical report (same level + source + message + context) if it
  repeats within 1 s, to stop render loops flooding `error_log`. `error_log` keeps the newest
  500 rows.
