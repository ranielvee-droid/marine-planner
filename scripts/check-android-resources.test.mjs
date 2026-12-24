import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { xmlWellFormed, manifestProblems, versionProblems, run } from './check-android-resources.mjs'

test('xmlWellFormed accepts valid resources and rejects broken ones', () => {
  assert.equal(xmlWellFormed('<?xml version="1.0"?>\n<!-- c -->\n<resources><color name="a">#000</color><item/></resources>'), true)
  assert.equal(xmlWellFormed('<resources><!-- uses --color-bg --><color name="a">#000</color></resources>'), false, 'double hyphen inside a comment')
  assert.equal(xmlWellFormed('<resources><color name="a">#000</resources>'), false, 'mismatched close')
  assert.equal(xmlWellFormed('<a></a><b></b>'), false, 'two roots')
  assert.equal(xmlWellFormed('<a>1 < 2</a>'), false, 'stray <')
  assert.equal(xmlWellFormed('<vector\n    android:width="24dp"\n    android:tint="?attr/x">\n  <path android:pathData="M1,1 L2,2"/>\n</vector>'), true)
})

test('manifestProblems lists each missing protection attribute', () => {
  const good = readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8')
  assert.deepEqual(manifestProblems(good), [])
  const bad = good.replace('android:allowBackup="false"', 'android:allowBackup="true"')
  assert.equal(manifestProblems(bad).length, 1)
  assert.match(manifestProblems(bad)[0], /allowBackup/)
})

test('versionProblems compares gradle versionName with package.json', () => {
  assert.deepEqual(versionProblems('versionCode 1\n versionName "0.1.0"', '0.1.0'), [])
  assert.match(versionProblems('versionCode 1\n versionName "1.0"', '0.1.0')[0], /differs/)
  assert.match(versionProblems('versionName "0.1.0"', '0.1.0')[0], /versionCode/)
  assert.match(versionProblems('', '0.1.0')[0], /not found/)
})

test('the checked-in Android project passes the full check', () => {
  assert.deepEqual(run(), [])
})

// ---------------------------------------------------------------------------
// Adversarial cases
// ---------------------------------------------------------------------------
import { notificationIconProblems, minSdkProblems, EXPECTED_RESOURCES } from './check-android-resources.mjs'

const vec = (inner, attrs = '') => `<vector xmlns:android="x" android:width="24dp"${attrs}>${inner}</vector>`

test('notificationIconProblems accepts white/transparent and rejects colour, theme attrs and bitmaps', () => {
  const shipped = readFileSync(new URL('../android/app/src/main/res/drawable/ic_stat_notify.xml', import.meta.url), 'utf8')
  assert.deepEqual(notificationIconProblems(shipped), [])
  assert.deepEqual(notificationIconProblems(vec('<path android:fillColor="#ffffff"/>')), [])
  assert.match(notificationIconProblems(vec('<path android:fillColor="#2BC4D6"/>'))[0], /white-on-transparent/)
  assert.match(notificationIconProblems(vec('<path android:fillColor="#F00"/>'))[0], /white-on-transparent/)
  assert.match(notificationIconProblems(vec('<path/>', ' android:tint="?attr/colorControlNormal"'))[0], /theme attributes/)
  assert.match(notificationIconProblems(vec('<path android:fillColor="@color/brand_teal"/>'))[0], /theme attributes/)
  assert.match(notificationIconProblems('<bitmap android:src="@drawable/x"/>').at(-1), /vector drawable/)
})

test('minSdkProblems enforces the architecture SDK levels', () => {
  const ok = 'ext {\n    minSdkVersion = 26\n    compileSdkVersion = 36\n    targetSdkVersion = 36\n}'
  assert.deepEqual(minSdkProblems(ok), [])
  assert.match(minSdkProblems(ok.replace('= 26', '= 24'))[0], /minSdkVersion is 24/)
  assert.match(minSdkProblems(ok.replace('targetSdkVersion = 36', 'targetSdkVersion = 35'))[0], /targetSdkVersion is 35/)
  assert.equal(minSdkProblems('').length, 3)
  const shipped = readFileSync(new URL('../android/variables.gradle', import.meta.url), 'utf8')
  assert.deepEqual(minSdkProblems(shipped), [])
})

test('xmlWellFormed edge cases: empty, truncated, self-closing root, attribute containing ">"', () => {
  assert.equal(xmlWellFormed(''), false)
  assert.equal(xmlWellFormed('<resources>'), false)
  assert.equal(xmlWellFormed('<resources/>'), true)
  assert.equal(xmlWellFormed('<a><b></a></b>'), false)
  assert.equal(xmlWellFormed('</a>'), false)
})

test('manifestProblems on an empty manifest lists every protection', () => {
  assert.equal(manifestProblems('').length, 7)
})

test('versionProblems ignores versionName in comments only when the real one matches', () => {
  assert.deepEqual(versionProblems('versionCode 12\nversionName "0.1.0"', '0.1.0'), [])
  assert.match(versionProblems('versionCode 1\nversionName "0.1.0-rc"', '0.1.0')[0], /differs/)
})

test('every expected resource path is unique and relative', () => {
  assert.equal(new Set(EXPECTED_RESOURCES).size, EXPECTED_RESOURCES.length)
  for (const p of EXPECTED_RESOURCES) assert.ok(!p.startsWith('/') && !p.includes('..'), p)
})

// ---------------------------------------------------------------------------
// Offline extras removed from the merged manifest; plugins synced (R2-11)
// ---------------------------------------------------------------------------
import { removalProblems, pluginSyncProblems, capacitorAndroidPlugins } from './check-android-resources.mjs'

test('removalProblems insists on removing exact alarms and the Play services hook', () => {
  const shipped = readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8')
  assert.deepEqual(removalProblems(shipped), [])
  const noExact = shipped.replace(/<uses-permission android:name="android\.permission\.SCHEDULE_EXACT_ALARM" tools:node="remove" \/>/, '')
  assert.match(removalProblems(noExact)[0], /SCHEDULE_EXACT_ALARM/)
  const requested = shipped.replace('android.permission.SCHEDULE_EXACT_ALARM" tools:node="remove"', 'android.permission.SCHEDULE_EXACT_ALARM"')
  assert.match(removalProblems(requested)[0], /SCHEDULE_EXACT_ALARM/)
  const keptService = shipped.replace(/(ModuleDependencies"\s*)tools:node="remove"/, '$1android:enabled="false"')
  assert.match(removalProblems(keptService)[0], /ModuleDependencies/)
  assert.match(removalProblems(shipped.replace('</manifest>', '<uses-permission android:name="android.permission.USE_EXACT_ALARM" /></manifest>')).at(-1), /USE_EXACT_ALARM/)
  // A mention inside a comment does not count as the removal.
  assert.equal(removalProblems('<manifest><!-- <service android:name="com.google.android.gms.metadata.ModuleDependencies" tools:node="remove" /> --></manifest>').length, 2)
})

test('pluginSyncProblems catches a plugin missing from the Android project (the camera case)', () => {
  const settings = "include ':capacitor-app'\nproject(':capacitor-app').projectDir = new File('../node_modules/@capacitor/app/android')\n"
  const build = "    implementation project(':capacitor-app')\n"
  assert.deepEqual(pluginSyncProblems(['@capacitor/app'], settings, build), [])
  assert.match(pluginSyncProblems(['@capacitor/app', '@capacitor/camera'], settings, build)[0], /@capacitor\/camera is not synced/)
  assert.match(pluginSyncProblems(['@capacitor/app'], settings, '')[0], /capacitor\.build\.gradle/)
  const plugins = capacitorAndroidPlugins()
  assert.ok(plugins.includes('@capacitor/camera'))
  assert.ok(!plugins.includes('@capacitor/android') && !plugins.includes('@capacitor/core'))
})

import { lightOnlyProblems } from './check-android-resources.mjs'

test('lightOnlyProblems rejects night resources and a DayNight parent theme', () => {
  assert.deepEqual(lightOnlyProblems(['values', 'drawable', 'drawable-land-hdpi'], '<style name="A" parent="Theme.AppCompat.Light.NoActionBar">'), [])
  assert.match(lightOnlyProblems(['values-night'], '')[0], /always light/)
  assert.equal(lightOnlyProblems(['drawable-night', 'drawable-port-night-hdpi'], '').length, 2)
  assert.match(lightOnlyProblems([], '<style name="A" parent="Theme.AppCompat.DayNight.NoActionBar">')[0], /DayNight/)
})
