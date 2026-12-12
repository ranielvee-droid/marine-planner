import type { CapacitorConfig } from '@capacitor/cli'

// appId is the Android package name. Changing it after the first install on a
// device means Android treats the app as a different app (data has to move by
// backup/restore), so confirm it before the first APK goes on a phone.
const config: CapacitorConfig = {
  appId: 'com.seafarerassistant.app',
  appName: 'Seafarer Assistant',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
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
      backgroundColor: '#0B1220',
      androidScaleType: 'CENTER_CROP',
      splashFullScreen: true,
      splashImmersive: false,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_notify',
      iconColor: '#2BC4D6',
    },
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },
  },
}

export default config
