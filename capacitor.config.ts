import type { CapacitorConfig } from '@capacitor/cli'

// Native colours, mirrored from src/design/tokens.css and android/app/src/main/res/values/colors.xml.
// The app has one light look: the splash is the accent blue with the white mark, and the WebView shows
// the light ground until the first paint. After boot src/app/systemBars.ts keeps the bars on the ground.
const GROUND = '#EDF2FB' // --color-bg
const ACCENT = '#1D5BF0' // --color-accent: the splash and the notification accent

// appId is the Android package name. Changing it after the first install on a
// device means Android treats the app as a different app (data has to move by
// backup/restore), so confirm it before the first APK goes on a phone.
const config: CapacitorConfig = {
  appId: 'com.seafarerassistant.app',
  appName: 'Seafarer Assistant',
  webDir: 'dist',
  // WebView background before the first paint.
  backgroundColor: GROUND,
  android: {
    allowMixedContent: false,
    backgroundColor: GROUND,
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
      backgroundColor: ACCENT,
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
      // Capacitor's LIGHT = dark icons on a light bar.
      style: 'LIGHT',
    },
    StatusBar: {
      // Pre-Android-15 devices only (ignored on 15+ where the bars are always transparent).
      overlaysWebView: true,
      style: 'LIGHT',
      backgroundColor: GROUND,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_notify',
      iconColor: ACCENT,
    },
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },
  },
}

export default config
