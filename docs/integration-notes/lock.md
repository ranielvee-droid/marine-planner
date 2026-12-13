# Integration notes: lock (PIN / fingerprint) and security settings

Paths: `src/features/lock/**`, `src/features/settings/security/**`, `src/i18n/locales/{en,fil}/lock.json`.
Built on `src/data/security` (pin, attempts, lockStore, autoLock, biometric, dbEncryption) and the kit's
`PinKeypad` / `PinDots`. Namespace `lock`.

## 1. What is exported

| Export | File | Notes |
|---|---|---|
| `LockScreen({ scope, onUnlocked? })` | `lock/LockScreen.tsx` | Replaces the shell placeholder; same path, named export and props. Unlock = `lockStore.unlock(scope)` then `onUnlocked()`. Must render inside `AppProviders` (reads `useSettings()` for `security.biometric`), which LockGate/MeGate already are. |
| `SetPinFlow({ mode?, onDone, onCancel, offerBiometric?, layout?, headingLevel? })` | `lock/SetPinFlow.tsx` | Choose -> confirm -> `setPin`. `mode: 'change'` verifies the current PIN first. `onDone({ biometric })`: `biometric` is true only after one successful `authenticateBiometric`. Writes no settings itself. Success toast + haptic inside. |
| `SetPinScreen` (default) | `lock/SetPinScreen.tsx` | Route `/onboarding/pin[?next=/path]`: set a PIN, then `security.appLock = true` (+ `biometric` if confirmed), navigate to `next` (default `/`, in-app paths only). If a PIN already exists it asks for it first (`mode: 'change'`), so the URL can never replace a PIN silently. Cancel goes to `next` with no change. |
| `VerifyPinSheet` | `lock/VerifyPinSheet.tsx` | "Enter your PIN to …" in a Sheet; reusable. |
| `useAutoLock(security, options?)`, `decideAutoLock(...)` | `lock/useAutoLock.ts` | See section 3. |
| `SecuritySettingsSection` (default) | `settings/security/SecuritySettingsSection.tsx` | Props `headingLevel?: 'h2' \| 'h3'`, `hideTitle?`. Render it bare (no Card around it): its groups are surfaces already. Uses `@container`, so it switches to two columns by its own width, not the window's. |
| `SecuritySettingsScreen` (default) | `settings/security/SecuritySettingsScreen.tsx` | The section as a page (route below). |
| `lockGuard()`, `resetLockGuard()` | `lock/guard.ts` | One attempt guard for every PIN prompt, so reopening a prompt never resets the count or the cool-down. |

Routes (`src/features/lock/routes.tsx`, both inside the shell, lazy):
- `/onboarding/pin` — handle `{ titleKey: 'lock:setPin.title', showBack: true }`.
- `/settings/security` — handle `{ titleKey: 'lock:settings.title', showBack: true }`. React Router ranks this static
  path above the settings placeholder's `/settings/*`, so it works today. **Settings module:** link a "Security" row to
  `/settings/security`, or render `<SecuritySettingsSection headingLevel="h3" />` inside your screen; do not also
  declare `/settings/security` (two identical paths: the first one wins silently).

## 2. Behaviour

- **PIN length is not revealed.** Six dot slots always; a seventh and eighth appear only as they are typed. Nothing
  auto-submits at a length; the user taps **Unlock** (or Enter on a keyboard). Fewer than 4 digits gives a hint and
  does not spend an attempt.
- **Wrong PIN:** dots clear, error haptic, a 240 ms shake of the dots (none under reduced motion), "Wrong PIN. N
  attempts left…" (count in the numeral face). After 5 the shared guard cools down for 30 s: the keypad and Unlock
  are disabled and the countdown runs live as a `Numeral` (`role="timer"`), refreshed every 250 ms.
- **Fingerprint:** button in the pad's bottom-left slot only when `getBiometricAvailability().available` **and**
  `security.biometric`. Availability is re-read on mount and whenever the page becomes visible. The app lock offers
  the system prompt once by itself when it appears (Android convention); the PIN pad stays underneath. Failure codes
  map to `lock:biometric.errors.*`; the plugin's `message` is never shown; a cancel shows nothing.
- **Theme control on the app lock:** the three-way `ThemeSwitcher` (direct to Night red, never through Day), top right;
  on short landscape windows (< 640 tall) it moves under the heading column and the pad sits on the right.
- **Hardware keyboard** (DeX): digits, Backspace, Enter, ignored while a text field has focus.
- **Errors:** a failing PIN store shows `common:errors.generic` and is reported via `reportError`.
- **Set PIN:** 4–8 digits; strength hint (runs, repeats, repeated pairs, years, DDMM/MMDD/DDMMYY/YYYYMMDD dates,
  a few common PINs) is advice only. Mismatch -> back to step one with "The PINs do not match". No draft is kept for
  this flow on purpose: PIN digits must never reach the database (`drafts.ts` writes to `app_setting`).
- **Security settings:** every change goes to local state and is written by `useAutosave` (delay 0) through
  `useSettings().patchSetting('security', …)`, with an `AutosaveIndicator` in the header and an error notice + Retry.
  - App lock on: with a PIN -> on; without -> `SetPinFlow` in a Sheet (offers fingerprint), on only when it completes.
    Off: needs the PIN (`VerifyPinSheet`).
  - Lock Me section: same rules as app lock (turning it off also needs the PIN, otherwise it would be a bypass).
  - Fingerprint: disabled with a full-contrast reason when unavailable (web: "Available only in the Android app";
    not enrolled; no sensor) or when no PIN is set. On -> one `authenticateBiometric` must succeed first.
  - Auto-lock after: Segmented At once / 1 / 5 / 15 min (`autoLockMinutes` 0/1/5/15).
  - Change PIN (current PIN first), Remove PIN (PIN first; clears the PIN, turns appLock/meLock/biometric off,
    `unlockAll()`), or Set a PIN when none.
  - Database encryption: disabled Toggle + an Info chip "Verify on device" + an InlineNotice. It stays disabled while
    `DB_ENCRYPTION_VERIFIED_ON_DEVICE` is false (security.md 2.5 asked to hide it; the owner's brief asked to show it
    disabled, which is what is built; nothing ever writes `dbEncrypted`).
  - The sentence "Your PIN is stored only on this device and is not included in backups." heads the PIN group.

## 3. Auto-lock: the shell already does it

`startBackgroundServices` in `src/app/boot.ts` listens to Capacitor `App.appStateChange`, which fires on Android and,
on the web, from `document.visibilitychange` (`@capacitor/app` web implementation). It re-reads the security setting
at resume, checks `hasPin()` and calls `lockAll(computeScopesToLock(...))` after `shouldLockAfterBackground`. So the
shell needs nothing more and **should not mount `useAutoLock`** (it would only repeat an idempotent lock).
`useAutoLock(security, { enabled?, hasPin?, lockAll?, now? })` listens to `visibilitychange` only, for hosts without
the shell listener; `decideAutoLock(hiddenAt, now, security, pinExists)` is the same rule as a pure function.

## 4. Screenshot / preview hook

`?lock=app`, `?lock=me` or `?lock=app,me` locks those scopes when the route table loads (`devLock.ts`, applied in
`routes.tsx`). Honoured in dev builds, and in production builds only together with the shell's demo mode
`?seed=demo` (that is how `scripts/screenshots.mjs` drives `vite preview`). It can only add a lock, never remove one.
`scripts/screenshot-routes.json` now has `lock-app` (`/?seed=demo&lock=app`), `lock-me` (`/me?seed=demo&lock=me`),
`settings-security` and `onboarding-pin`. In the demo there is no PIN, so the forced lock cannot be unlocked:
reload without the query. Interaction states (wrong PIN, cool-down, set-PIN sheet with the weak hint) were checked
by driving the UI; no seeding helper was needed.

## 4a. Review fixes (adversarial pass)

- **Stacked PIN prompts and the hardware keyboard.** Every `PinPanel` listened to `window` keydown, so when auto-lock
  covered an open "Enter your PIN to turn off app lock" sheet, one typed PIN + Enter unlocked the app AND silently
  confirmed the hidden sheet (app lock off). Now only the newest mounted panel handles keys (a small stack in
  `PinPanel.tsx`); the older one gets them back when the newer unmounts.
- **`SetPinFlow` gained `onSaved`**, called right after `setPin` succeeds and before the optional fingerprint step.
  Settings and `/onboarding/pin` apply "PIN set" / `appLock: true` there, so dismissing the sheet (Escape, Back,
  scrim) at the fingerprint step no longer leaves a stored PIN with the UI saying "No PIN set" (which then let
  "Set a PIN" replace it without the old PIN).
- `SetPinFlow` reads typed digits and the saving flag from refs: two key presses before a re-render keep both
  digits, and a double Enter on Save calls `setPin` once.
- A fingerprint unlock resets the shared attempt guard.
- The app/Me lock says "No PIN is set on this device…" when no PIN is stored (forced `?lock=` in the demo, or a
  cleared record), instead of a keypad that can never open.
- The fingerprint row's reason ("Available only in the Android app.", "Set a PIN first…") is drawn under the
  Toggle in `text-text-muted` with an Info icon; inside the disabled Toggle it was in `text-disabled-fg`, which is
  near-invisible in Night.

## 5. Requests (files outside this module)

1. **`src/app/shell/shell.test.tsx` — two tests assume the placeholder** ("covers the app while `app` is locked; the
   placeholder lock screen unlocks it" and "unlocks `me` through MeGate…"). They render `LockGate`/`MeGate` without
   providers and expect an immediate unlock. Replace them with, for example:
   ```tsx
   vi.mock('@/data/security/pin', async (orig) => ({ ...(await orig<object>()), verifyPin: async (p: string) => p === '2580' }))
   it('covers the app while `app` is locked and opens after the PIN', async () => {
     act(() => useLockStore.getState().lock('app'))
     const { db } = await renderWithProviders(<LockGate><p>content</p></LockGate>)
     expect(screen.getByTestId('lock-gate')).toBeInTheDocument()
     for (const d of '2580') fireEvent.click(screen.getByRole('button', { name: d }))
     fireEvent.click(screen.getByTestId('pin-submit'))
     await waitFor(() => expect(useLockStore.getState().locked.app).toBe(false))
     expect(screen.getByText('content')).toBeInTheDocument()
     await db.close()
   })
   ```
   (same pattern for MeGate with `lock('me')`). With these two out, the whole suite passes (758 tests).
2. **Onboarding module:** `/onboarding/pin` is mounted inside the shell (this module's `routes.tsx` is mounted there).
   If onboarding wants it full page with its own header, add
   `{ path: '/onboarding/pin', lazy: async () => ({ Component: (await import('@/features/lock/SetPinScreen')).default }) }`
   to the onboarding routes and drop it from `src/features/lock/routes.tsx` (or embed `<SetPinFlow layout="screen" …/>`
   in an onboarding step and write `security.appLock` yourself). Use `?next=/onboarding/<following-step>` to come back.
3. **Settings module:** see section 1 (link to `/settings/security` or embed the section without a Card).
4. **`src/i18n/locales/en/shell.json`:** `lock.placeholder` is no longer used.
5. **Kit (optional):** `Toggle` has no trailing slot, so the database encryption status chip sits under the row;
   a `trailing` prop would put it on the row. `Segmented` labels do not wrap at 412 dp, hence "At once" instead of
   "Immediately".

## 6. Tests

`src/features/lock/__tests__/` (pinStrength + devLock + safeNext, LockScreen, SetPinFlow + SetPinScreen, useAutoLock)
and `src/features/settings/security/SecuritySettingsSection.test.tsx`: 65 tests. `pin.ts` and `biometric.ts` are
mocked (`__tests__/mocks.ts`); the settings tests use the sql.js test DB and assert the stored `security` setting.
Cool-down uses fake `setInterval` and an injected guard clock.

## 7. Verify on device

- Fingerprint prompt from the lock screen (auto-offer once, retry button, lockout code -> words, cancel -> silence).
- `selectionChanged` on keys, error notification haptic on a wrong PIN, success haptic on unlock.
- PBKDF2 verify time on a mid-range phone (the Unlock button shows busy while it runs).
- Return from background after 0 / 1 / 5 / 15 min with app lock and the Me lock on.
