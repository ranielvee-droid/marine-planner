import type { CapacitorConfig } from '@capacitor/cli'

// Brand constants mirrored from scripts/make-icons.mjs (BRAND) and android/app/src/main/res/values/colors.xml.
const NAVY = '#0B1220'
const TEAL = '#2BC4D6'

// appId is the Android package name. Changing it after the first install on a
// device means Android treats the app as a different app (data has to move by
// backup/restore), so confirm it before the first APK goes on a phone.
const config: CapacitorConfig = {
  appId: 'com.seafarerassistant.app',
  appName: 'Seafarer Assistant',
  webDir: 'dist',
  // WebView background before the first paint: never a white flash in a red-lit bridge.
  backgroundColor: NAVY,
  android: {
    allowMixedContent: false,
    backgroundColor: NAVY,
    // Resizable so Android split-screen and Samsung DeX can re-layout the app.
    // (Manifest attributes are set in android/app/src/main/AndroidManifest.xml.)
  },
  plugins: {
    CapacitorSQLite: {
      androidIsEncryption: true,
      androidBiometric: {
        biometricAuth: false,
        biometricTitle: 'Unlock Seafarer Assistant',
        biometricSubTitle: 'Use your fingerprint to open the database',
      },
    },
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 0,
      backgroundColor: NAVY,
      androidScaleType: 'CENTER_CROP',
      splashFullScreen: true,
      splashImmersive: false,
    },
    // Capacitor 8 replaced the old `android.adjustMarginsForEdgeToEdge` option with the
    // built-in SystemBars plugin. With `insetsHandling: 'css'` the WebView is edge-to-edge on
    // Android 15/16 and both `env(safe-area-inset-*)` and `--safe-area-inset-*` carry the real
    // system-bar sizes, so the shell pads the top bar / bottom nav itself (viewport-fit=cover
    // is set in index.html; the hint below avoids a layout jump while that is detected).
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
      // Light icons on the navy bars; the ThemeProvider adjusts this at runtime per theme.
      style: 'DARK',
    },
    StatusBar: {
      // Pre-Android-15 devices only (ignored on 15+ where the bars are always transparent).
      overlaysWebView: true,
      style: 'DARK',
      backgroundColor: NAVY,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_notify',
      iconColor: TEAL,
    },
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },
  },
}

export default config
