# Backup / restore + autosave: integration notes

Owner paths: `src/data/backup/**`, `src/data/autosave/**`, `src/data/platform/files.ts`.

## 1. How other modules use it

- **Service:** `const backup = createBackupService(db)` (from `@/data/backup`). Optional deps:
  `{ store, appVersion, readAttachment, writeAttachment, now, pickFile }`. The default store
  comes from `createBackupStore()`: Android uses `Documents/SeafarerAssistant/Backups/`, and
  the web uses IndexedDB `seafarer-backups`/`files`.
  - `backupNow({ password? })` saves the file, logs it to `backup_log`, prunes to
    `backup.keep`, and returns `{ saved, manifest, encrypted, pruned }`.
  - `listBackups()`, `readBackup(name)`, `deleteBackup(name)`, `share(name)` (native share
    sheet; returns `false` on web), `download(name)` (web Blob download; returns `false` on
    native).
  - `importFromFile()` returns `{ fileName, bytes } | null`. It uses the file picker on
    native and a hidden `<input type=file>` on web. `null` means the user cancelled.
  - `inspect(bytes, password?)` returns `{ manifest, preview, encrypted, integrity: { ok,
    problems, details } }` and never touches the DB. `problems` are stable codes
    (`manifest-missing`, `manifest-invalid`, `data-missing`, `data-invalid`,
    `checksum-mismatch`, `schema-mismatch`, `newer-schema`, `counts-mismatch`,
    `attachments-mismatch`) for i18n. It throws `BackupError` only when the file can't be
    opened at all: `not-a-backup`, `password-required`, `wrong-password` or `corrupt`.
  - `restoreFrom(bytes, { password, fileName? })` writes a `pre-restore` backup first, then
    restores in one transaction, re-runs `migrate()`, and logs a `restore`. **After it
    resolves, the caller must reload settings, theme and i18n** (§8). The simplest way is
    `location.reload()`.
  - `runScheduler()` is for boot and resume (§3f): it creates the daily `auto` backup when
    one is due, prunes, logs, and sets `backup.lastAutoAt`. It returns `{ autoBackup:
    'created'|'not-due'|'disabled'|'failed', error?, pruned, showReminder }`. Show a toast
    when the result is `failed`. Use `showReminder` to drive the Dashboard card, and call
    `acknowledgeReminder()` when the user dismisses that card.
- **Errors:** `BackupError` has `code`: `not-a-backup | password-required | wrong-password |
  corrupt | integrity | newer-schema | invalid-row | restore-failed | storage | invalid-name`.
  The UI maps the code to i18n text.
- **Autosave:** `useAutosave({ value, save, delay?, equals? })` returns `{ status, error,
  flush, retry }`. Bind `flush` to `onBlur`. Visibility, pagehide and unmount flushes are
  built in.
- **Drafts:** `saveDraft(db, key, obj)`, `loadDraft(db, key, zodSchema?)` and
  `clearDraft(db, key)` are stored in `app_setting` as `draft.<key>`. Drafts are included in
  backups. The onboarding module should use the key `onboarding`. (§7 mentions
  `onboarding.draft`; the task spec chose `draft.<key>` so that drafts don't pass through the
  typed `onboarding` setting.)

## 2. Requests to the integrator

1. **`src/test/setup.ts` breaks `// @vitest-environment node`.** It reads `window.matchMedia`
   without checking that `window` exists, so every node-environment test suite fails with
   "window is not defined". Please wrap the block in
   `if (typeof window !== 'undefined' && !window.matchMedia) { … }`. My tests run under the
   default jsdom environment, so nothing is blocked. In jsdom, compare bytes as
   `Array.from(...)`, not with `toEqual` on `Uint8Array`, because jsdom and Node use
   different realms.
2. **Android permissions/manifest:** you may need to verify that writing to
   `Directory.Documents` works without legacy storage on Android 11+ (API 30+). Capacitor
   Filesystem 8 writes app-created files to the public Documents folder through MediaStore
   rules. If that fails on device, either add
   `android:requestLegacyExternalStorage="true"` (only helps up to API 29), or switch
   `AndroidBackupStore`'s directory to `Directory.External`. The latter is not visible in
   Files under "Documents".
3. **Share sheet:** `@capacitor/share` with a `Directory.Cache` uri relies on the `cache-path`
   entry in `android/app/src/main/res/xml/file_paths.xml`. It is present now; please keep it.
4. **Attachment store:** no attachment file store exists yet (Phase 1 has no attachments).
   When one is added, pass `readAttachment` and `writeAttachment` to
   `createBackupService`.
5. **Security interplay:** a restore treats the `device` and `security` settings as
   belonging to this phone (`DEVICE_LOCAL_SETTING_KEYS`, overridable with
   `preserveSettingKeys`). The local rows are kept; if this phone has none, the backup's rows
   are dropped and defaults apply. Reason: the PIN (Preferences), biometrics and
   `dbEncrypted` (the state of this database file) are per device, so restoring another
   phone's `appLock: true` or `dbEncrypted: true` would describe a PIN or an encryption state
   that does not exist here. The security module still needs to handle "appLock true but no
   PIN" defensively, because the setting can be edited in other ways.
6. **Restore errors:** `BackupError('restore-failed')` with `details.restored === true` means
   the data was replaced but the follow-up `migrate()` failed. Show a different message from
   the rolled-back case (the pre-restore backup is the way back).

No dependency or config changes are needed.

## 3. Verify on device

- Backup files appear in Files → Documents → SeafarerAssistant → Backups and can be copied to
  a USB-C drive.
- `importFromFile()` with `readData: true` loads the whole file through the bridge as base64.
  Fine for Phase 1 sizes; revisit if backups grow beyond tens of MB.
- Share sheet opens with the `.seabak` file attached.
- The PBKDF2 cost (600 000 iterations) is about 0.1 s in Node. Check the time on a mid-range
  phone's WebView.

## 4. Behaviour notes

- `restoreBackup` validates and prepares every insert before deleting anything. A bad row
  (`invalid-row`) or a failing insert (`restore-failed`, for example a foreign-key
  violation) rolls everything back. `beforeReplace` runs after verification and before the
  transaction. If it throws, nothing is restored.
- When a NOT NULL column with a default receives NULL from a backup, the default applies.
  When a NOT NULL column without a default is missing, the row is rejected with
  `"<table> row N: column \"x\" is required"`.
- BLOB cells (none in schema v1) are stored in `data.json` as `{ "$b64": "…" }`.
- File names that collide within the same second get `-2`, `-3`, … suffixes, which sort
  numerically as newer than the plain name. Pruning counts every backup file (auto, manual
  and pre-restore), newest first. Pre-restore
  backups do not trigger pruning themselves.
- Restore inflates only `manifest.json`, `data.json` and `attachments/<safe id>` entries,
  and writes only attachment files whose id has a restored `attachment` row.
- Backup passwords are NFC-normalised before key derivation, so the same accented password
  typed on two keyboards opens the file.
- A backup that was saved but whose `backup_log` row failed is still reported as a success
  (`SchedulerResult.logError`; `backupNow` reports a warning), and `lastAutoAt` is set, so a
  broken log cannot make every boot create another backup.
- The scheduler starts the reminder clock (`lastReminderAt = now`) on its first run, so a
  fresh install isn't reminded on day one. A `lastAutoAt` or `lastReminderAt` in the future
  (the clock was set back) counts as due.
