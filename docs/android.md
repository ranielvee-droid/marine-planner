# Android: build, install and test

This page is for the owner of the phone and tablet the app runs on. It explains how to get the
app onto a Samsung Galaxy S25 Ultra or Galaxy Tab S11 Ultra (any Android 8.0+ device works; minSdk 26 per the architecture contract),
how to check that it really works offline, and how a signed release will be set up later.

## 1. Where the APK comes from

There is no Android SDK on the development machine, so the APK is built by GitHub Actions
(`.github/workflows/android.yml`). Every push to `main` or a `claude/**` branch, and every pull
request, runs two jobs:

1. **Web**: typecheck, lint, unit tests, production build, the offline static check
   (`node scripts/offline-check.mjs --static`) and a check that the Android icons/splash exist.
2. **Android debug APK**: `npm ci`, `npm run build`, `npx cap sync android`,
   `./gradlew assembleDebug`, and uploads the APK as an artifact.

### Download the APK

1. Open the repository on GitHub and go to the **Actions** tab.
2. Click the latest green run of **Build** for the branch you want.
3. Scroll to **Artifacts** at the bottom and download **seafarer-assistant-debug-apk**.
   GitHub delivers it as a `.zip`; inside is `seafarer-assistant-debug-<commit>.apk`.
   Artifacts are kept for 30 days.

## 2. Install on the phone or tablet

Android only installs apps from outside the Play Store if you allow it for the app that opens
the file. This is a one-time setting per source app.

### Option A: Files app (no computer needed on board)

1. Copy the `.apk` to the device (USB cable, SD card, Quick Share, or download the zip on the
   device itself and extract it with **My Files**).
2. Open **My Files**, tap the `.apk`.
3. Android asks to allow installs from *My Files*: tap **Settings**, switch on
   **Allow from this source**, go back, tap **Install**.
4. If Play Protect warns about an unknown developer, choose **More details → Install anyway**.
   This happens because the debug APK is not signed with a published key (see section 4).
5. When done, you can switch **Allow from this source** off again
   (Settings → Apps → My Files → Install unknown apps).

### Option B: USB with adb (from a computer)

1. On the device: Settings → About phone → Software information → tap **Build number** seven
   times to enable Developer options; then Settings → Developer options → **USB debugging** on.
2. Connect the cable, accept the "Allow USB debugging?" prompt on the device.
3. On the computer (Android platform-tools installed): `adb install -r seafarer-assistant-debug-<commit>.apk`
   (`-r` keeps the app data when updating).

### Updating

Installing a newer debug APK over an older one keeps your data **only if both were signed with
the same key**. Every GitHub Actions run uses a fresh debug key, so Android will refuse the
update ("App not installed as package conflicts"). Until release signing exists (section 4):
export a backup from inside the app first, uninstall, install the new APK, restore the backup.

## 3. Airplane-mode test (proves the app is offline)

Do this once per new APK, on each device:

1. Install the APK and open it once with the network on (nothing should need the network, but
   this proves the first-run path too).
2. Force-stop the app (long-press icon → App info → Force stop).
3. Turn on **Airplane mode**, and make sure Wi-Fi and Bluetooth are also off.
4. Open the app. Check: it starts, the splash is navy (no white flash), every screen in the
   navigation opens, fonts and icons render, switching Day / Dark / Night themes works, adding
   and editing a record works, and notifications scheduled for a minute ahead fire.
5. Rotate the device, use split-screen (tablet) and Samsung DeX if available: the layout should
   re-flow without reloading.
6. Turn airplane mode off again.

Anything that fails only in airplane mode is a bug: the app must never need the network.

## 4. Debug APK vs signed release

- A **debug APK** is signed with an auto-generated debug key, includes debugging hooks
  (`android:debuggable`), and is meant for testing. It installs fine by sideloading but cannot be
  published, and each CI build may use a different key (see *Updating* above).
- A **release APK/AAB** is signed with a private key that you own and keep forever. Updates
  signed with the same key install over the old version and keep data. Losing the key means you
  can never update that installed app again, only uninstall and reinstall.

### How release signing will be set up (later phase)

1. Create a keystore once, on a computer you trust, and keep two offline backups:
   `keytool -genkeypair -v -keystore seafarer-release.jks -alias seafarer -keyalg RSA -keysize 4096 -validity 10000`
2. In GitHub: Settings → Secrets and variables → Actions → **New repository secret**, add:
   - `ANDROID_KEYSTORE_BASE64`: output of `base64 -w0 seafarer-release.jks`
   - `ANDROID_KEYSTORE_PASSWORD`: the keystore password
   - `ANDROID_KEY_ALIAS`: the alias (e.g. `seafarer`)
   - `ANDROID_KEY_PASSWORD`: the key password
3. The commented *Prepare release signing (optional)* block in the workflow is then enabled,
   and `android/app/build.gradle` gets a `signingConfigs.release` that reads those values from
   environment variables. The keystore file itself is never committed (`*.jks` and `*.keystore`
   are in `.gitignore`).

## 5. Running locally with Android Studio

Requirements: Node 22 (see `.nvmrc`), Android Studio (bundles a JDK 21 and the SDK; install
Android SDK Platform 36).

```sh
npm ci                 # uses the repo .npmrc (legacy-peer-deps)
npm run build          # web bundle into dist/
npx cap sync android   # copies dist/ and plugin code into android/
npx cap open android   # or open the android/ folder in Android Studio
```

In Android Studio pick the device (USB debugging on) and press **Run**. Shortcut for a
command-line debug build: `npm run android:debug` (APK in `android/app/build/outputs/apk/debug/`).

To change the icon or splash, edit the SVG sources in `assets/` (or the mark in
`scripts/make-icons.mjs`) and run `npm run icons`; it regenerates `assets/*.png`, all launcher
mipmaps, splash drawables and the notification icon. Commit the generated files.

To refresh the documentation screenshots: `npm run build && npm run screenshots`
(options: `--set <name>`, `--theme day|dark|night`, `--viewport <name>`, `--routes <file>`).

## 6. Data stays on the device (no cloud backup)

The manifest sets `allowBackup="false"`, `fullBackupContent="false"` and
`dataExtractionRules="@xml/data_extraction_rules"`, which exclude all app data from Google
cloud backup and from device-to-device transfer (Smart Switch). The database is encrypted on
the device. This means **uninstalling the app or losing the phone loses the data** unless you
have exported a backup from inside the app and kept that file somewhere safe. Make exports a
habit, especially before changing APKs.

## 7. Why the INTERNET permission is still in the manifest

The app makes no network requests: there is no server, no analytics and no remote content, and
the CI offline check fails the build if the bundle references external resources. However,
Capacitor's WebView loads the app from a local `https://localhost` scheme that it serves from
inside the APK, and Capacitor's template declares `android.permission.INTERNET`. Removing it
may affect how the WebView handles that local origin on some Android/WebView versions. Whether
it can be removed safely is an experiment to run **on the real devices** (remove it, build,
repeat the airplane-mode test and the full feature check), not something CI can prove. Until
then it stays, and offline behaviour is guaranteed by the code and the checks, not by the
permission.
