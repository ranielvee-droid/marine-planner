/** Open-source components bundled in the app (Settings → About). Names are proper nouns, not UI copy. */
export interface LicenceEntry {
  name: string
  licence: string
}

export const LICENCES: readonly LicenceEntry[] = [
  { name: 'React, React DOM', licence: 'MIT' },
  { name: 'React Router', licence: 'MIT' },
  { name: 'Vite', licence: 'MIT' },
  { name: 'Tailwind CSS', licence: 'MIT' },
  { name: 'Motion', licence: 'MIT' },
  { name: 'Lucide', licence: 'ISC' },
  { name: 'Zustand', licence: 'MIT' },
  { name: 'Zod', licence: 'MIT' },
  { name: 'i18next, react-i18next', licence: 'MIT' },
  { name: 'date-fns, @date-fns/tz', licence: 'MIT' },
  { name: 'fflate', licence: 'MIT' },
  { name: 'Capacitor (core, Android)', licence: 'MIT' },
  { name: 'Capacitor plugins: App, Camera, Device, Filesystem, Haptics, Keyboard, Local Notifications, Preferences, Share, Splash Screen, Status Bar', licence: 'MIT' },
  { name: 'Camera native library: io.ionic.libs:ioncamera-android', licence: 'MIT' },
  { name: 'Android libraries: AndroidX (core, appcompat, camera, exifinterface), Material Components, Gson, Kotlin and kotlinx.coroutines', licence: 'Apache-2.0' },
  { name: '@capacitor-community/sqlite', licence: 'MIT' },
  { name: '@capawesome/capacitor-file-picker', licence: 'MIT' },
  { name: '@aparajita/capacitor-biometric-auth', licence: 'MIT' },
  { name: 'sql.js', licence: 'MIT' },
  { name: 'jeep-sqlite', licence: 'MIT' },
  { name: 'pdf-lib', licence: 'MIT' },
  { name: '@pdf-lib/fontkit, @pdf-lib/standard-fonts, @pdf-lib/upng', licence: 'MIT' },
  {
    name: 'Bundled in @pdf-lib/fontkit: restructure, iconv-lite, unicode-trie, unicode-properties, tiny-inflate, dfa, clone, deep-equal, base64-arraybuffer, buffer, base64-js, Node.js events/stream/util ports',
    licence: 'MIT',
  },
  { name: 'Bundled in @pdf-lib/fontkit: brotli (brotli.js; decoder from Google brotli)', licence: 'MIT AND Apache-2.0' },
  { name: 'Bundled in @pdf-lib/fontkit: ieee754', licence: 'BSD-3-Clause' },
  { name: 'pako', licence: 'MIT AND Zlib' },
  { name: 'tslib', licence: '0BSD' },
  { name: 'Atkinson Hyperlegible Next and Mono (fonts)', licence: 'OFL-1.1' },
  { name: 'Coastlines for the great-circle picture: world-atlas, made from Natural Earth data', licence: 'ISC, data in the public domain' },
  { name: 'Red Hat Display and Red Hat Text (fonts)', licence: 'OFL-1.1' },
]
