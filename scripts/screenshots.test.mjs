import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseArgs, normaliseRoutes, normaliseViewports, fileNameFor, contactSheetHtml, THEMES } from './screenshots.mjs'

test('parseArgs reads --flag value pairs and bare flags', () => {
  assert.deepEqual(parseArgs(['--set', 'phase1', '--theme', 'night', '--verbose']), { set: 'phase1', theme: 'night', verbose: true })
  assert.deepEqual(parseArgs([]), {})
})

test('normaliseRoutes accepts strings and objects and derives names', () => {
  const routes = normaliseRoutes({ routes: ['/', { path: '/settings/backup' }, { path: '/x', name: 'custom', waitFor: '#root' }] })
  assert.deepEqual(routes.map((r) => r.name), ['home', 'settings-backup', 'custom'])
  assert.equal(routes[2].waitFor, '#root')
})

test('normaliseRoutes rejects empty lists and bad paths', () => {
  assert.throws(() => normaliseRoutes({ routes: [] }), /non-empty/)
  assert.throws(() => normaliseRoutes({ routes: ['settings'] }), /must start with/)
  assert.throws(() => normaliseRoutes({}), /non-empty/)
})

test('normaliseViewports validates dimensions', () => {
  assert.deepEqual(normaliseViewports({ 'phone-portrait': [412, 915] }), [{ name: 'phone-portrait', width: 412, height: 915 }])
  assert.throws(() => normaliseViewports({ bad: [0, 10] }), /integers/)
  assert.throws(() => normaliseViewports({ bad: ['412', 915] }), /integers/)
  assert.throws(() => normaliseViewports({}), /at least one/)
})

test('file names follow <name>--<viewport>--<theme>.png', () => {
  assert.equal(fileNameFor({ name: 'home' }, { name: 'tablet-landscape' }, 'night'), 'home--tablet-landscape--night.png')
})

test('contact sheet is self-contained and escapes text', () => {
  const routes = [{ path: '/', name: 'home' }]
  const viewports = [{ name: 'phone-portrait', width: 412, height: 915 }]
  const html = contactSheetHtml({ set: 'p<1>', routes, viewports, themes: THEMES, shots: [{ file: 'home--phone-portrait--day.png', pageErrors: 0 }] })
  assert.match(html, /^<!doctype html>/)
  assert.ok(html.includes('p&lt;1&gt;'), 'escapes the set name')
  assert.ok(html.includes('src="home--phone-portrait--day.png"'))
  assert.ok(html.includes('not captured'), 'marks missing themes')
  assert.ok(!/https?:\/\//.test(html), 'no external resources')
  assert.ok(!/<link|<script/.test(html), 'inline only')
})
