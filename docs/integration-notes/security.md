# Integration notes — security + platform wrappers + i18n + lib

Module paths: `src/data/security/**`, `src/data/platform/{capacitor,haptics,notifications}.ts`,
`src/i18n/**`, `src/lib/**`. Everything below is either a request for a change in a shared file
(the integrator applies it) or a wiring note for the shell / feature modules.

## 1. Requests for shared files

### 1.1 `vite.config.ts` — expose the app version to web builds

`appVersion()` (`src/data/platform/capacitor.ts`) reads `App.getInfo()` on Android and
`import.meta.env.VITE_APP_VERSION` / `VITE_APP_BUILD` on web. Vite only exposes `VITE_*` keys,
so please define them from `package.json`:

```ts
import { readFileSync } from 'node:fs'
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

export default defineConfig({
  // ...existing config
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(pkg.version),
    'import.meta.env.VITE_APP_BUILD': JSON.stringify(process.env.GITHUB_SHA?.slice(0, 7) ?? 'local'),
  },
})
```

Without this the web build reports `0.0.0` (tests cover both paths). Android is unaffected.

### 1.2 Android resources — notification icon

`scheduleBackupReminder()` and `capacitor.config.ts` both reference the drawable `ic_stat_notify`.
It does not exist yet under `android/app/src/main/res/drawable*/`. Please add a monochrome
(white on transparent) 24 dp vector, e.g. `drawable/ic_stat_notify.xml`, when generating icons
(`scripts/make-icons.mjs`). Android shows a blank square if the drawable is missing.

Permissions are already declared by the plugins' own manifests (`POST_NOTIFICATIONS`,
`SCHEDULE_EXACT_ALARM`, `VIBRATE`, `USE_BIOMETRIC`); nothing to add to the app manifest.
The backup reminder is scheduled with `isExactNotification: false` on purpose, so the
"Alarms & reminders" system screen never pops up.

### 1.3 Nothing else

No dependency, tsconfig or ESLint change is needed. `src/i18n/types.d.ts` augments i18next
with `defaultNS: 'common'` only; translation keys stay loosely typed (`string`) so feature
modules can add namespaces concurrently without breaking each other's typecheck.

## 2. Wiring notes for the shell (`src/app/boot.ts`, `App.tsx`)

### 2.1 i18n

```ts
import { initI18n } from '@/i18n'
await initI18n(settings.language)            // boot step 2c; idempotent
await changeLanguage(code)                    // settings screen; returns the applied code
```

Resources are gathered with `import.meta.glob('./locales/*/*.json', { eager: true })`:
**folder = language, file name = namespace**. A feature adds `src/i18n/locales/en/<feature>.json`
(and optionally `fil/<feature>.json`) and uses `useTranslation('<feature>')` or
`useT('<feature>')`; nothing else to register. `fil` falls back to `en` per key.
To also honour architecture.md §11 (`t('feature.key')` against the default namespace), every
feature file is mirrored into `common` under its file name (`settings.json` → `common.settings.*`),
unless `common` already owns that top-level key (it is never overwritten). So a feature file
should contain its keys directly (`{ "title": … }`), not wrapped in its own name.
`initI18n` is safe to call concurrently (boot and a provider): callers share one init.

`common.json` contains: `app.*`, `actions.*`, `status.*`, `theme.{day,dark,nightRed,night,auto,themeToggleLabel}`,
`nav.*`, `offline.badge`, `disclaimer.crossCheck`, `autosave.*`, `errors.generic`, `units.*`,
`time.{utc,shipTime}`, `language.*`, `yes`, `no`, `loading`, `emptyGeneric`.
`theme.night` is an alias of `theme.nightRed` so `t(\`theme.${settings.theme}\`)` works with the
stored value `'night'`.

### 2.2 Lock + auto-lock

```ts
import { lockStore, useLockStore, selectLocked } from '@/data/security/lockStore'
import { computeScopesToLock, shouldLockAfterBackground } from '@/data/security/autoLock'
import { hasPin } from '@/data/security/pin'

// boot step 2d
if (await hasPin()) lockStore.getState().lockAll(computeScopesToLock(settings.security))

// App 'appStateChange' (or document visibilitychange on web)
let hiddenAt: string | null = null
App.addListener('appStateChange', async ({ isActive }) => {
  if (!isActive) { hiddenAt = nowIso(); return }
  if (await hasPin() && shouldLockAfterBackground(hiddenAt, nowIso(), settings.security.autoLockMinutes)) {
    lockStore.getState().lockAll(computeScopesToLock(settings.security))
  }
  hiddenAt = null
})

// AppShell / Me routes
const appLocked = useLockStore(selectLocked('app'))
```

`locked` is a `Record<'app' | 'me', boolean>` (the task text supersedes the `Set` in
architecture.md §9). No-op updates return the same state, so no re-render storms.

### 2.3 PIN pad (lock feature)

`setPin` / `verifyPin` / `clearPin` / `hasPin` from `@/data/security/pin` (PBKDF2-SHA-256,
310 000 iterations, Preferences key `sa.pin`). Validate with `isValidPin` before calling
`setPin` (it rejects with `InvalidPinError` otherwise). Wrap the pad with
`createAttemptGuard()` (5 attempts, 30 s cool-down, in memory) and show `remainingMs()`.

### 2.4 Biometric

`getBiometricAvailability()` on mount and on resume; `authenticateBiometric({ reason, title, subtitle, cancelTitle })`
returns `{ ok: true }` or `{ ok: false, code, message, cancelled }` and never throws.
`code` is a `BiometryErrorType` string (`userCancel`, `biometryLockout`, …) or
`unsupported-platform` / `unknown`; map codes to the lock feature's i18n keys, do not display `message`.
Device credentials are not offered: the app PIN is the only fallback.

### 2.5 Database encryption (Android only, NOT device-verified)

`src/data/security/dbEncryption.ts` wraps `CapacitorSQLite.{isSecretStored,setEncryptionSecret,changeEncryptionSecret,isDatabaseEncrypted}`.
The data module's `openDatabase()` must support the one-time re-open with
`createConnection('seafarer', true, 'encryption', 1, false)` after `setEncryptionSecret()`,
then `mode: 'secret'` on later opens. Keep the settings toggle hidden while
`DB_ENCRYPTION_VERIFIED_ON_DEVICE` is `false`; flipping `security.dbEncrypted` before the
re-open succeeded could lock the user out of their own database.

### 2.6 Haptics and notifications

- `setHapticsEnabled(flag)` — there is no `haptics` setting yet; if one is added, call this on
  boot and on change. All helpers are no-ops on web and never throw.
- `ensureNotificationPermission()` → `'granted' | 'denied' | 'unavailable'` (web = unavailable).
- `scheduleBackupReminder(atIso, { title, body })` → `7001 | null`; `cancelBackupReminder()`.
  The backup scheduler owns *when*; this module only talks to the plugin.

### 2.7 Platform

`isNative()`, `platform()`, `isAndroid()`, `appVersion()`, `deviceInfo()` from
`@/data/platform/capacitor`. `deviceInfo().deviceId` is `Device.getId()` on Android and a UUID
persisted under Preferences `sa.deviceId` on web — suitable as the default for the `device.id` setting.

## 3. Lib conventions

- `lib/dates.ts`: `formatYmd(ymd, locale)` is the **display** formatter (`12 Dec 2026`); the data
  module's `domain/ymd.ts` has a `formatYmd(parts)` that builds the `YYYY-MM-DD` string. Different
  jobs, same name — import from the right module.
- `formatIsoTime(iso, { use24h, display, zoneOffsetMinutes })` takes the `time` setting fields directly.
- `lib/format.ts`: formatters return `''` for non-finite input (bearings return `---`), so the UI
  decides the placeholder.

## 4. Review notes (adversarial pass)

- PIN records with `iterations` above `PIN_MAX_ITERATIONS` (5 000 000) are treated as corrupt, so a
  tampered record cannot freeze the lock screen in a multi-hour PBKDF2 derivation.
- A corrupt or unreadable `sa.pin` record reads as "no PIN" (`hasPin()` false), i.e. the lock fails
  open rather than locking the user out forever. Anyone able to write Preferences could delete the
  record anyway; the PIN is a shoulder-surfing guard, not protection against a rooted device.
- The attempt guard caps the remaining cool-down at `cooldownMs` when the clock goes backwards.
- `deviceInfo()` de-duplicates concurrent first-launch calls so only one web device id is minted.
- `verifyPin`/`setPin` still reject if Preferences itself fails (storage error); the lock screen
  should catch and show `errors.generic`.

At the time of this review `npm run typecheck` passes for the whole repo.
