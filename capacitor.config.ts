import type { CapacitorConfig } from '@capacitor/cli'

// Native colours, mirrored from src/design/tokens.css and android/app/src/main/res/values/colors.xml.
// Launch surfaces (WebView before first paint, splash, initial status bar) are black: DESIGN.md
// Night rule 2, and the one colour that never flashes on a dark-adapted bridge in any theme. After
// boot the bars follow the painted theme (src/app/systemBars.ts).
const LAUNCH_BLACK = '#000000'
// Dark theme --color-accent (teal-300): the notification accent.
const ACCENT = '#56D3D7'

// appId is the Android package name. Changing it after the first install on a
// device means Android treats the app as a different app (data has to move by
// backup/restore), so confirm it before the first APK goes on a phone.
const config: CapacitorConfig = {
  appId: 'com.seafarerassistant.app',
  appName: 'Seafarer Assistant',
  webDir: 'dist',
  // WebView background before the first paint: never a white or navy flash on a red-lit bridge.
  backgroundColor: LAUNCH_BLACK,
  android: {
    allowMixedContent: false,
    backgroundColor: LAUNCH_BLACK,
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
      backgroundColor: LAUNCH_BLACK,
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
      // Light icons on the black launch bars; src/app/systemBars.ts adjusts this per theme.
      style: 'DARK',
    },
    StatusBar: {
      // Pre-Android-15 devices only (ignored on 15+ where the bars are always transparent).
      overlaysWebView: true,
      style: 'DARK',
      backgroundColor: LAUNCH_BLACK,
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
