import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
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

// ---------------------------------------------------------------------------
// Adversarial cases
// ---------------------------------------------------------------------------
import { validateOptions, assertSafeName, selectRuns, splitList, themeInitScript } from './screenshots.mjs'

test('parseArgs accepts --flag=value and keeps "=" inside values', () => {
  assert.deepEqual(parseArgs(['--set=phase-2', '--routes=a=b.json']), { set: 'phase-2', routes: 'a=b.json' })
})

test('validateOptions rejects unknown flags, bare flags and unsafe set names', () => {
  assert.throws(() => validateOptions(parseArgs(['--sett', 'x'])), /unknown flag --sett/)
  assert.throws(() => validateOptions(parseArgs(['--theme'])), /--theme needs a value/)
  assert.throws(() => validateOptions({ set: '../../etc' }), /no path separators/)
  assert.throws(() => validateOptions({ set: 'a/b' }), /no path separators/)
  assert.throws(() => validateOptions({ set: '' }), /needs a value/)
  assert.throws(() => validateOptions({ port: '80a' }), /--port/)
  assert.throws(() => validateOptions({ port: '70000' }), /--port/)
  assert.deepEqual(validateOptions({ set: 'phase1', port: '4174' }), { set: 'phase1', port: '4174' })
})

test('assertSafeName refuses traversal, separators, unicode and over-long names', () => {
  for (const bad of ['..', 'a..b', '.hidden', 'a b', 'a\\b', 'Ünïcode', 'x'.repeat(65), '']) assert.throws(() => assertSafeName(bad, 'name'), /must be/, bad)
  assert.equal(assertSafeName('tablet-landscape_2.x', 'name'), 'tablet-landscape_2.x')
})

test('normaliseRoutes refuses duplicate names, unsafe explicit names and empty waitFor', () => {
  assert.throws(() => normaliseRoutes({ routes: ['/settings', { path: '/settings/', name: 'settings' }] }), /duplicate route name "settings"/)
  assert.throws(() => normaliseRoutes({ routes: [{ path: '/x', name: '../x' }] }), /route name/)
  assert.throws(() => normaliseRoutes({ routes: [{ path: '/x', waitFor: '  ' }] }), /waitFor/)
  assert.throws(() => normaliseRoutes({ routes: [42] }), /must start with/)
  assert.throws(() => normaliseRoutes(null), /non-empty/)
})

test('normaliseRoutes derives safe names from odd paths', () => {
  const r = normaliseRoutes({ routes: ['/certificates?tab=all#top', '/ÜBER', '/@@'] })
  assert.deepEqual(r.map((x) => x.name), ['certificates-tab-all-top', 'ber', 'route'])
  for (const x of r) assert.match(x.name, /^[a-z0-9][a-z0-9._-]*$/)
})

test('normaliseViewports refuses unsafe viewport names and fractional sizes', () => {
  assert.throws(() => normaliseViewports({ '../x': [1, 1] }), /viewport name/)
  assert.throws(() => normaliseViewports({ p: [412.5, 915] }), /integers/)
  assert.throws(() => normaliseViewports({ p: [412] }), /integers/)
  assert.deepEqual(normaliseViewports({ p: { width: 599, height: 600 } }), [{ name: 'p', width: 599, height: 600 }])
})

test('the shipped viewports and routes files are valid', () => {
  const vps = normaliseViewports(JSON.parse(readFileSync(new URL('./viewports.json', import.meta.url), 'utf8')))
  assert.deepEqual(vps.map((v) => v.name), ['phone-portrait', 'phone-landscape', 'tablet-portrait', 'tablet-landscape', 'tablet-medium-portrait'])
  assert.deepEqual(vps.find((v) => v.name === 'tablet-medium-portrait'), { name: 'tablet-medium-portrait', width: 800, height: 1280 })
  const routes = normaliseRoutes(JSON.parse(readFileSync(new URL('./screenshot-routes.json', import.meta.url), 'utf8')))
  assert.ok(routes[0].path.startsWith('/'), 'first route is an app path')
})

test('selectRuns filters themes and viewports and rejects unknown names', () => {
  const viewportsAll = normaliseViewports({ a: [1, 1], b: [2, 2] })
  assert.deepEqual(selectRuns({ opts: {}, viewportsAll }).themes, THEMES)
  const sel = selectRuns({ opts: { theme: 'night, day,night', viewport: 'b' }, viewportsAll })
  assert.deepEqual(sel.themes, ['night', 'day'])
  assert.deepEqual(sel.viewports.map((v) => v.name), ['b'])
  assert.throws(() => selectRuns({ opts: { theme: 'red' }, viewportsAll }), /unknown theme "red"/)
  assert.throws(() => selectRuns({ opts: { theme: ',' }, viewportsAll }), /empty/)
  assert.throws(() => selectRuns({ opts: { viewport: 'a,zz' }, viewportsAll }), /unknown viewport "zz"/)
  assert.deepEqual(splitList(' a ,, b '), ['a', 'b'])
})

test('themeInitScript stores the bare theme name and sets data-theme (architecture §3)', () => {
  const store = new Map()
  const listeners = []
  const dataset = {}
  const saved = { localStorage: globalThis.localStorage, document: globalThis.document }
  globalThis.localStorage = { setItem: (k, v) => store.set(k, v) }
  globalThis.document = { documentElement: { dataset }, addEventListener: (_e, fn) => listeners.push(fn) }
  try {
    themeInitScript('night')
    assert.equal(store.get('sa.theme'), 'night', 'not JSON-quoted')
    assert.equal(dataset.theme, 'night')
    dataset.theme = 'day'
    listeners.forEach((fn) => fn())
    assert.equal(dataset.theme, 'night', 're-applied on DOMContentLoaded')
    // storage that throws (private mode) must not stop data-theme from being set
    globalThis.localStorage = { setItem: () => { throw new Error('denied') } }
    themeInitScript('dark')
    assert.equal(dataset.theme, 'dark')
  } finally {
    globalThis.localStorage = saved.localStorage
    globalThis.document = saved.document
  }
})

test('contact sheet escapes hostile route paths and has no remote URLs or scripts', () => {
  const routes = [{ path: '/"><script>alert(1)</script>', name: 'x' }]
  const viewports = [{ name: 'v', width: 1, height: 1 }]
  const html = contactSheetHtml({ set: 's', routes, viewports, themes: ['day'], shots: [] })
  assert.ok(!html.includes('<script>'))
  assert.ok(html.includes('&lt;script&gt;'))
  assert.match(html, /0 screenshot\(s\)/)
})
