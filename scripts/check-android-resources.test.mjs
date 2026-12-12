import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { xmlWellFormed, manifestProblems, versionProblems, run } from './check-android-resources.mjs'

test('xmlWellFormed accepts valid resources and rejects broken ones', () => {
  assert.equal(xmlWellFormed('<?xml version="1.0"?>\n<!-- c -->\n<resources><color name="a">#000</color><item/></resources>'), true)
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
