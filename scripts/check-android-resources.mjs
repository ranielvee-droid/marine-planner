#!/usr/bin/env node
/**
 * Sanity check of the Android project that can run without an Android SDK (CI "web" job, local).
 *   - every generated launcher / splash / notification resource exists (see scripts/make-icons.mjs)
 *   - every XML resource is well-formed
 *   - the app stays light in system dark mode: no night resource folders and no DayNight parent theme
 *   - the manifest keeps the data-protection attributes the product relies on
 *   - the release (main) manifest never requests android.permission.INTERNET (100 % offline)
 *   - library-added extras stay removed: SCHEDULE_EXACT_ALARM (alerts are inexact) and the
 *     camera library's Play services ModuleDependencies hook (strictly offline)
 *   - every Capacitor plugin in package.json is synced into the Android project (npx cap sync)
 *   - versionName in android/app/build.gradle matches package.json "version"
 * Exit code 1 with a list of problems; 0 when clean.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, resolve, extname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const RES = join(ROOT, 'android', 'app', 'src', 'main', 'res')

export const DENSITIES = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']
export const EXPECTED_RESOURCES = [
  ...DENSITIES.flatMap((d) => ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png', 'ic_launcher_background.png'].map((f) => `mipmap-${d}/${f}`)),
  'mipmap-anydpi-v26/ic_launcher.xml',
  'mipmap-anydpi-v26/ic_launcher_round.xml',
  'drawable/ic_stat_notify.xml',
  'drawable/splash.png',
  'drawable/splash_mark.xml',
  'drawable/launch_screen.xml',
  ...DENSITIES.flatMap((d) => [`drawable-port-${d}/splash.png`, `drawable-land-${d}/splash.png`]),
  'values/colors.xml',
  'values/styles.xml',
  'values/strings.xml',
  'xml/data_extraction_rules.xml',
]

/** Cheap well-formedness check: balanced tags, one root, no stray '<'. Good enough to catch truncated or hand-edited files. */
export function xmlWellFormed(text) {
  // XML forbids "--" inside a comment (aapt2 rejects the file), and a comment must not end in "-".
  for (const c of text.matchAll(/<!--([\s\S]*?)-->/g)) {
    if (c[1].includes('--') || c[1].endsWith('-')) return false
  }
  const stripped = text.replace(/<!--[\s\S]*?-->/g, '').replace(/<\?[\s\S]*?\?>/g, '')
  const stack = []
  const tagRe = /<\s*(\/)?\s*([A-Za-z_][\w.:-]*)([^<>]*?)(\/)?>/g
  let last = 0
  let roots = 0
  let m
  while ((m = tagRe.exec(stripped))) {
    const between = stripped.slice(last, m.index)
    if (between.includes('<') || between.includes('>')) return false
    last = tagRe.lastIndex
    const [, closing, name, , selfClosing] = m
    if (closing) {
      if (stack.pop() !== name) return false
      if (stack.length === 0) roots++
    } else if (selfClosing) {
      if (stack.length === 0) roots++
    } else {
      stack.push(name)
    }
  }
  const tail = stripped.slice(last)
  if (tail.includes('<') || tail.includes('>')) return false
  return stack.length === 0 && roots === 1
}

/** One light look (DESIGN.md): Android must find nothing to switch to in system dark mode. */
export function lightOnlyProblems(resourceDirs, stylesXml) {
  const problems = resourceDirs.filter((name) => /(^|-)night(-|$)/.test(name)).map((name) => `res/${name}: the app is always light, remove the night variant`)
  if (/parent="[^"]*DayNight/.test(stylesXml)) problems.push('values/styles.xml: use a Theme.AppCompat.Light parent, not DayNight (the app is always light)')
  return problems
}

/** Read the manifest attributes we insist on. */
export function manifestProblems(manifest) {
  const problems = []
  const need = {
    'android:allowBackup="false"': 'allowBackup must stay false (no cloud backup of ship/personal data)',
    'android:fullBackupContent="false"': 'fullBackupContent must stay false',
    'android:dataExtractionRules="@xml/data_extraction_rules"': 'dataExtractionRules must point at xml/data_extraction_rules',
    'android:resizeableActivity="true"': 'resizeableActivity must stay true (split-screen / DeX)',
    'android:windowSoftInputMode="adjustResize"': 'windowSoftInputMode must stay adjustResize',
    'android:icon="@mipmap/ic_launcher"': 'application icon must be @mipmap/ic_launcher',
    'android:roundIcon="@mipmap/ic_launcher_round"': 'round icon must be @mipmap/ic_launcher_round',
  }
  for (const [attr, why] of Object.entries(need)) if (!manifest.includes(attr)) problems.push(`AndroidManifest.xml: ${why} (missing ${attr})`)
  return problems
}

/**
 * Release-manifest rules added in the polish pass (kept apart from manifestProblems, whose count
 * the tests pin): no INTERNET permission, and predictive Back stays on.
 */
export function releaseManifestProblems(manifest) {
  const problems = [...internetPermissionProblems(manifest)]
  if (!manifest.includes('android:enableOnBackInvokedCallback="true"')) {
    problems.push('AndroidManifest.xml: enableOnBackInvokedCallback must stay true (predictive Back, Android 13+) (missing android:enableOnBackInvokedCallback="true")')
  }
  return problems
}

/**
 * 100 % offline: the release manifest must not request INTERNET. The only allowed mention is a
 * `tools:node="remove"` declaration, which strips the permission if a library manifest adds it.
 * Live reload, if ever needed, belongs in a debug-only manifest (android/app/src/debug).
 */
export function internetPermissionProblems(manifest) {
  const stripped = manifest.replace(/<!--[\s\S]*?-->/g, '')
  const declarations = stripped.match(/<uses-permission(?:-sdk-\d+)?\b[^>]*android\.permission\.INTERNET[^>]*>/g) ?? []
  const requested = declarations.filter((tag) => !/tools:node\s*=\s*"remove"/.test(tag))
  return requested.length ? ['AndroidManifest.xml: android.permission.INTERNET is requested in the release manifest (the app is 100 % offline; use tools:node="remove" or a debug-only manifest)'] : []
}

/**
 * Library manifests add things the offline app must not keep; the main manifest strips them with
 * tools:node="remove": the exact-alarm permission (@capacitor/local-notifications; every alert is
 * scheduled inexact) and the Play services ModuleDependencies service (ioncamera-android).
 */
export const REQUIRED_REMOVALS = [
  {
    re: /<uses-permission\b[^>]*android\.permission\.SCHEDULE_EXACT_ALARM[^>]*>/,
    why: 'SCHEDULE_EXACT_ALARM must be removed (tools:node="remove"): alerts are inexact and must never open the "Alarms and reminders" screen',
  },
  {
    re: /<service\b[^>]*com\.google\.android\.gms\.metadata\.ModuleDependencies[^>]*>/,
    why: 'the camera library\'s com.google.android.gms.metadata.ModuleDependencies service must be removed (tools:node="remove") to stay strictly offline',
  },
]

export function removalProblems(manifest) {
  const stripped = manifest.replace(/<!--[\s\S]*?-->/g, '')
  const problems = []
  for (const { re, why } of REQUIRED_REMOVALS) {
    const tag = stripped.match(re)?.[0]
    if (!tag || !/tools:node\s*=\s*"remove"/.test(tag)) problems.push(`AndroidManifest.xml: ${why}`)
  }
  if (/<uses-permission\b[^>]*android\.permission\.USE_EXACT_ALARM[^>]*>/.test(stripped.replace(/<uses-permission\b[^>]*tools:node\s*=\s*"remove"[^>]*>/g, ''))) {
    problems.push('AndroidManifest.xml: USE_EXACT_ALARM must not be requested (alerts are inexact)')
  }
  return problems
}

/**
 * Every Capacitor plugin the web app depends on must be in android/capacitor.settings.gradle and
 * app/capacitor.build.gradle (otherwise the native side throws "plugin not implemented" at run
 * time). `plugins` lists the npm names of the dependencies whose package.json has `capacitor.android`.
 */
export function pluginSyncProblems(plugins, settingsGradle, buildGradle) {
  const problems = []
  for (const name of plugins) {
    if (!settingsGradle.includes(`node_modules/${name}/android`)) {
      problems.push(`capacitor.settings.gradle: Capacitor plugin ${name} is not synced (run "npx cap sync android")`)
      continue
    }
    const project = settingsGradle.match(new RegExp(`project\\('(:[^']+)'\\)\\.projectDir = new File\\('\\.\\./node_modules/${name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}/android'\\)`))?.[1]
    if (project && !buildGradle.includes(`implementation project('${project}')`)) {
      problems.push(`app/capacitor.build.gradle: Capacitor plugin ${name} (${project}) is not a dependency (run "npx cap sync android")`)
    }
  }
  return problems
}

/** npm dependencies that are Capacitor plugins with an Android part (reads node_modules). */
export function capacitorAndroidPlugins(root = ROOT) {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const out = []
  for (const name of Object.keys(pkg.dependencies ?? {})) {
    const path = join(root, 'node_modules', name, 'package.json')
    if (!existsSync(path)) continue
    const dep = JSON.parse(readFileSync(path, 'utf8'))
    if (dep.capacitor?.android && name !== '@capacitor/android') out.push(name)
  }
  return out.sort()
}

export function versionProblems(gradle, pkgVersion) {
  const m = gradle.match(/versionName\s+"([^"]+)"/)
  if (!m) return ['build.gradle: versionName not found']
  if (m[1] !== pkgVersion) return [`build.gradle: versionName "${m[1]}" differs from package.json version "${pkgVersion}"`]
  if (!/versionCode\s+\d+/.test(gradle)) return ['build.gradle: versionCode not found']
  return []
}

/**
 * The notification small icon is drawn by the system UI as an alpha mask: only white or
 * transparent colours, and no theme-attribute tint (it is inflated outside the app theme).
 */
export function notificationIconProblems(xml) {
  const problems = []
  const colours = xml.match(/#[0-9A-Fa-f]{3,8}\b/g) ?? []
  const allowed = new Set(['#00000000', '#FFFFFFFF', '#FFFFFF', '#FFF', '#0000'])
  if (colours.some((c) => !allowed.has(c.toUpperCase()))) problems.push('drawable/ic_stat_notify.xml must be white-on-transparent only (Android uses it as an alpha mask)')
  if (/android:(?:fillColor|strokeColor|tint)\s*=\s*"[?@]/.test(xml)) problems.push('drawable/ic_stat_notify.xml must not reference theme attributes or colour resources (the system UI inflates it outside the app theme)')
  if (!/<vector\b/.test(xml)) problems.push('drawable/ic_stat_notify.xml must be a vector drawable')
  return problems
}

/** docs/architecture.md §1 fixes minSdk 26 and compile/target SDK 36. */
export const SDK = { min: 26, compile: 36, target: 36 }
export function minSdkProblems(variablesGradle) {
  const problems = []
  for (const [key, want] of [['minSdkVersion', SDK.min], ['compileSdkVersion', SDK.compile], ['targetSdkVersion', SDK.target]]) {
    const m = variablesGradle.match(new RegExp(`\\b${key}\\s*=\\s*(\\d+)`))
    if (!m) problems.push(`variables.gradle: ${key} not found`)
    else if (Number(m[1]) !== want) problems.push(`variables.gradle: ${key} is ${m[1]}, architecture contract says ${want}`)
  }
  return problems
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

export function run() {
  const problems = []
  for (const rel of EXPECTED_RESOURCES) if (!existsSync(join(RES, rel))) problems.push(`missing resource res/${rel} (run "npm run icons")`)
  for (const f of walk(RES).filter((f) => extname(f) === '.xml')) {
    if (!xmlWellFormed(readFileSync(f, 'utf8'))) problems.push(`malformed XML: ${f.slice(ROOT.length + 1)}`)
  }
  const stylesPath = join(RES, 'values', 'styles.xml')
  problems.push(...lightOnlyProblems(readdirSync(RES), existsSync(stylesPath) ? readFileSync(stylesPath, 'utf8') : ''))
  const manifestPath = join(ROOT, 'android', 'app', 'src', 'main', 'AndroidManifest.xml')
  if (existsSync(manifestPath)) {
    const manifest = readFileSync(manifestPath, 'utf8')
    problems.push(...manifestProblems(manifest), ...releaseManifestProblems(manifest), ...removalProblems(manifest))
  }
  else problems.push('AndroidManifest.xml missing')
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  problems.push(...versionProblems(readFileSync(join(ROOT, 'android', 'app', 'build.gradle'), 'utf8'), pkg.version))
  const statPath = join(RES, 'drawable', 'ic_stat_notify.xml')
  if (existsSync(statPath)) problems.push(...notificationIconProblems(readFileSync(statPath, 'utf8')))
  problems.push(...minSdkProblems(readFileSync(join(ROOT, 'android', 'variables.gradle'), 'utf8')))
  problems.push(
    ...pluginSyncProblems(
      capacitorAndroidPlugins(),
      readFileSync(join(ROOT, 'android', 'capacitor.settings.gradle'), 'utf8'),
      readFileSync(join(ROOT, 'android', 'app', 'capacitor.build.gradle'), 'utf8'),
    ),
  )
  return problems
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = run()
  if (problems.length) { console.error('check-android-resources: ' + problems.length + ' problem(s)\n  ' + problems.join('\n  ')); process.exit(1) }
  console.log(`check-android-resources: OK (${EXPECTED_RESOURCES.length} resources present, XML well-formed, manifest and version consistent)`)
}
