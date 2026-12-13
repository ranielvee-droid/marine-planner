# Integration notes: Backup & Restore screens and the Settings hub

Paths: `src/features/backup/**`, `src/features/settings/**` (except `settings/security/**`, owned by the lock
module), `src/i18n/locales/{en,fil}/{backup,settings}.json`. Namespaces `backup` and `settings`.

## 1. Routes

| Path | Screen | Handle |
|---|---|---|
| `/backup` | `BackupScreen` (lazy) | `backup:title`, Back |
| `/settings` | `SettingsScreen` (lazy) | `settings:title`, Back |
| `/settings/{appearance,language,units,time,alerts,security,errors,about}` | children of `/settings`, render nothing; `SettingsScreen` reads the section from the path, so the hub keeps its scroll on tablets | `settings:sections.<id>.title` (`lock:settings.title` for security) |

Layout: `PanelLayout`. Backup: status + actions + USB card in the list panel, stored backups + automatic-backup
settings in the detail panel (stacked on phones). Settings: hub list beside the section from medium up
(Appearance when the URL names none); on phones the hub or one section.

**`/settings/security` is declared here too.** The settings route table is mounted before the lock module's,
so this one wins (checked in the browser: the hub shows beside the lock module's `SecuritySettingsSection`,
which is lazy-loaded in `sections/SecuritySlot.tsx`). The lock module's own `/settings/security` page is now
unreachable but harmless. Request: drop it from `src/features/lock/routes.tsx` (lock.md section 1 asked for a
single declaration; this keeps the Settings layout on tablets). The `settings-security` screenshot route still
works (`[data-testid='security-settings']` is inside the section).

## 2. Behaviour

- **Backup status:** newest stored file (not the log) → `deriveBackupStatus`: OK under 2 days, Due under 7,
  Overdue from 7 days or when there is none ("No backup yet"). Last time, auto on/off, count, location
  (Android `Documents › SeafarerAssistant › Backups`, web "Browser storage on this device").
- **Back up now:** Sheet with an optional password (shown/hidden, strength advice, repeat field, min 6, warning
  that a lost password cannot be recovered), indeterminate progress while `backupNow` runs, success toast +
  `haptics.success`, mapped error inside the sheet + `haptics.error`.
- **Stored backups:** date/time (time setting's zone), file name, size, "Encrypted" chip from `backup_log`
  (the file is not opened); Share (native) or Download (web); Delete behind an alertdialog.
- **Share latest:** native only.
- **Restore:** `importFromFile` → `inspect` (an encrypted file asks for its password; wrong password stays on
  that step with the message) → preview (integrity chip with icon + words and the problem list, created date,
  app and data versions, person, ships, device, encryption, row counts table) → warning that data is replaced and
  a safety backup is written first → `restoreFrom` with progress (sheet cannot be dismissed) → full-panel
  "Restore complete" with **Reload app** (`window.location.reload()`). A file with integrity problems offers
  "Choose another file" instead of Restore. `restore-failed` with `details.restored` shows Reload too.
- **Errors:** `backupErrorKey()` maps every `BackupError` code; a `storage` error whose cause mentions
  permission/denied (or a `NotAllowedError`/`SecurityError`) maps to the permission message.
- **Automatic backups card:** Toggle auto daily, Segmented keep 3/7/14, reminder 3/7/14 d/Off. Autosave
  patches only `{ autoDaily, keep, reminderDays }`, so the scheduler's `lastAutoAt`/`lastReminderAt` survive.
- **Settings:** every field autosaves through `useSettings().setSetting` (delay 0) with an `AutosaveIndicator`
  beside the section title. Theme applies through `useThemeStore.setTheme` (instant cut) and is saved;
  Day/Dark swatches are not drawn in Night red (a white swatch would light the bridge); swatches use
  `data-theme` on the swatch element so tokens re-scope. Language switches live. Units, Time (UTC/ship time,
  offset chips −10…+10 plus "Other" parsed by `parseZoneOffset` + bare hours like `8`/`-9.5`, 24-hour Toggle,
  live preview), Alerts (6/3/1 multi-select chips, on-the-day Toggle, Phase 2 note), Error log (expand for
  stack, Copy all via Clipboard API with a textarea fallback, Clear behind a confirm, designed empty state),
  About (version from `appVersion()`, privacy note, licences table, `/dev/kit` link in DEV builds only).

Deviation: the ship time offset is a wrapping chip group, not a Segmented: 13 choices do not fit a Segmented
at 412 dp (segments are at least 88 wide and do not wrap).

## 3. Screenshot / preview hook

`/backup?seed=demo&backupDemo=1` (dev builds, or any build with `?seed=demo`) writes one real backup encrypted
with the demo-only password `demo-only-password`, once per page load, beside the automatic backup the boot
scheduler writes for the demo profile. The query is read when the route table loads (`backupDemo.ts`).
Registered routes: `backup`, `settings`, `settings-appearance`, `settings-errors`, `settings-about`.

## 4. Requests (files outside this module)

1. **Settings schema (`src/domain/settings.ts`): add `haptics: boolean` (default true).** Until then the
   vibration choice is stored in `localStorage['sa.haptics']` (`'0'`/`'1'`) by
   `src/features/settings/hapticsPreference.ts` and applied with `setHapticsEnabled` when the settings route
   table loads (module side effect in `settings/routes.tsx`, i.e. at app start). After the key exists, call
   `setHapticsEnabled(settings.haptics)` in `SettingsProvider` and switch `AppearanceSection` to
   `setSetting('haptics')`; it is then also included in backups.
2. **Settings schema: let `backup.reminderDays` be 0 = off** (today `min(1)`). "Off" is stored as 365
   (`REMINDER_OFF_DAYS`, the schema maximum) and shown as Off; the scheduler then reminds once a year.
3. **Lock routes:** drop the duplicate `/settings/security` (section 1).
4. **`src/design/icons.ts` (optional):** a folder icon (`FolderOpen`) for "Restore from file…" and a clock-free
   glyph for the Time section (`Globe` or `Watch`); today they use `Upload` and `Calendar`, because `Clock` is the
   fixed "Due" glyph.
5. **Kit (optional):** `KeyValue` `layout="stacked"` still right-aligns values from medium up
   (`medium:text-right` on `dd`), so the backup status card uses its own small `dl`.
6. **Shell:** pre-existing `src/app/shell/shell.test.tsx` LockGate/MeGate failures are lock.md request 1, not
   this module.

## 4a. Review fixes (adversarial pass)

- **Restore complete** is now a full-screen `role="dialog"` layer over the shell (no tab bar to leave by), and
  if the screen unmounts any other way (Android Back) it re-boots too (`reloadApp` once, guarded): after a restore
  the in-memory settings and stores are stale and must not be written back over the restored data.
- **Typed ship time offsets must be on a quarter hour** (`+05:17`, `UTC+8:20` are refused; `+05:45`, `+08:45`
  accepted). Choosing "Other" from a preset now starts with an empty field (placeholder `+5:45`) and focuses it;
  the saved offset stays until a valid one is typed.
- `/settings/<section>` child routes have a null Component (`NoOutlet.tsx`), so React Router no longer logs an
  "empty leaf route" warning on every Settings visit.
- About: platform shown as a translated word (`about.platforms.*`); licence names no longer in the numeral face;
  "Build" only in the numeral face when it is a number.
- Checked in the browser (vite preview, 4 sizes x 3 themes): no console errors, no requests off localhost, no
  horizontal overflow, no target under 44 px in `main`, no Night red colour with G or B above 0 (swatches excluded,
  they re-scope `data-theme` on purpose); Back up now with password (too short / mismatch / ok), download, restore of
  that file with wrong then right password, safety backup written (3 rows after), Reload; settings persist across
  reload after in-app navigation.
- Not this module (data/web persistence): a value typed and followed *immediately* by a full page load
  (address-bar navigation) was lost once on the web build in testing (likely the sql.js file is persisted asynchronously after
  the autosave's `pagehide` flush; not investigated further). In-app navigation and reloads after a moment keep it. Android is unaffected.

## 5. Tests (63)

`src/features/backup/__tests__/` (status derivation, sizes, zone-aware date-time, password advice, reminder
mapping, every error code + i18n presence, list with encrypted flags, delete confirm, Back up now with/without
password and failure mapping, restore preview → confirm → Reload, encrypted restore with wrong then right
password, cancelled picker, newer-schema refusal, preview rendering from a manifest, integrity problems,
settings card writes that keep `lastAutoAt`) and `src/features/settings/__tests__/` (zone parsing, error log
text, clipboard fallback, haptics preference, hub navigation, writes for Appearance, Language, Units, Time
(preset + custom + 12-hour), Alerts, error log expand/copy/clear/copy failure, About, Security slot) on the
sql.js test DB.

## 6. Verify on device

- Share latest / row share opens the Android share sheet with the `.seabak`.
- Restore from a file picked in Files (USB-C drive), then Reload app.
- Storage permission message if Documents is not writable (backup.md request 2).
- Haptics on Back up now, delete, restore success and toggles; the vibration toggle turns them off.
