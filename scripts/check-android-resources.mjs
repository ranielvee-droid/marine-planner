#!/usr/bin/env node
/**
 * Sanity check of the Android project that can run without an Android SDK (CI "web" job, local).
 *   - every generated launcher / splash / notification resource exists (see scripts/make-icons.mjs)
 *   - every XML resource is well-formed
 *   - the manifest keeps the data-protection attributes the product relies on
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
  ...DENSITIES.flatMap((d) => [`drawable-port-${d}/splash.png`, `drawable-land-${d}/splash.png`]),
  'values/colors.xml',
  'values/styles.xml',
  'values/strings.xml',
  'xml/data_extraction_rules.xml',
]

/** Cheap well-formedness check: balanced tags, one root, no stray '<'. Good enough to catch truncated or hand-edited files. */
export function xmlWellFormed(text) {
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

export function versionProblems(gradle, pkgVersion) {
  const m = gradle.match(/versionName\s+"([^"]+)"/)
  if (!m) return ['build.gradle: versionName not found']
  if (m[1] !== pkgVersion) return [`build.gradle: versionName "${m[1]}" differs from package.json version "${pkgVersion}"`]
  if (!/versionCode\s+\d+/.test(gradle)) return ['build.gradle: versionCode not found']
  return []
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
  const manifestPath = join(ROOT, 'android', 'app', 'src', 'main', 'AndroidManifest.xml')
  if (existsSync(manifestPath)) problems.push(...manifestProblems(readFileSync(manifestPath, 'utf8')))
  else problems.push('AndroidManifest.xml missing')
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  problems.push(...versionProblems(readFileSync(join(ROOT, 'android', 'app', 'build.gradle'), 'utf8'), pkg.version))
  const stat = readFileSync(join(RES, 'drawable', 'ic_stat_notify.xml'), 'utf8')
  if (/#[0-9A-Fa-f]{6,8}/.test(stat.replace(/#00000000|#FFFFFFFF/g, ''))) problems.push('drawable/ic_stat_notify.xml must be white-on-transparent only (Android uses it as an alpha mask)')
  return problems
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = run()
  if (problems.length) { console.error('check-android-resources: ' + problems.length + ' problem(s)\n  ' + problems.join('\n  ')); process.exit(1) }
  console.log(`check-android-resources: OK (${EXPECTED_RESOURCES.length} resources present, XML well-formed, manifest and version consistent)`)
}
