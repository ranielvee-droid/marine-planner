import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scanText } from './offline-check.mjs'

const urls = (t) => scanText(t).map((h) => h.url)

test('flags remote loads in HTML, CSS and JS', () => {
  assert.deepEqual(urls('<script src="https://cdn.example/x.js"></script>'), ['https://cdn.example/x.js'])
  assert.deepEqual(urls('<link rel="stylesheet" href="//fonts.example/css">'), ['//fonts.example/css'])
  assert.deepEqual(urls('<img srcset="https://img.example/a.png 2x">'), ['https://img.example/a.png'])
  assert.deepEqual(urls('<form action="https://collect.example/post">'), ['https://collect.example/post'])
  assert.deepEqual(urls('a{background:url("https://img.example/bg.png")}'), ['https://img.example/bg.png'])
  assert.deepEqual(urls('@import "https://fonts.example/a.css";'), ['https://fonts.example/a.css'])
  assert.deepEqual(urls('<meta http-equiv="refresh" content="0; url=https://x.example/">'), ['https://x.example/'])
})

test('flags network APIs called with a literal remote URL', () => {
  assert.equal(scanText('fetch("https://api.example/v1")').length, 1)
  assert.equal(scanText('fetch(`//api.example/v1`)').length, 1)
  assert.equal(scanText('navigator.sendBeacon("https://t.example/b",d)').length, 1)
  assert.equal(scanText('new EventSource("https://s.example/stream")').length, 1)
  assert.equal(scanText('new Worker("https://w.example/w.js")').length, 1)
  assert.equal(scanText('import("https://esm.example/mod.js")').length, 1)
  assert.equal(scanText('xhr.open("GET","https://api.example/x")').length, 1)
  assert.equal(scanText('new WebSocket("wss://ws.example/")').length, 1)
})

test('ignores XML namespaces, the local origin, relative loads and mere mentions', () => {
  assert.deepEqual(scanText('<svg xmlns="http://www.w3.org/2000/svg"><use href="#a"/></svg>'), [])
  assert.deepEqual(scanText('<script src="/assets/index.js"></script><img src="./a.png">'), [])
  assert.deepEqual(scanText('fetch("https://localhost/_capacitor_file_/x")'), [])
  assert.deepEqual(scanText('fetch("http://127.0.0.1:4173/x")'), [])
  assert.deepEqual(scanText('const docs = "see https://example.org for details"'), [])
  assert.deepEqual(scanText(''), [])
})

test('a look-alike of the allowed hosts is still flagged', () => {
  assert.equal(scanText('<script src="https://localhost.evil.example/x.js">').length, 1)
  assert.equal(scanText('<script src="https://www.w3.org.evil.example/x.js">').length, 1)
})

// ---------------------------------------------------------------------------
// Exports click-through (R2-15): flow logic against a fake page (no browser)
// ---------------------------------------------------------------------------
import { clickThroughExports, EXPORT_KINDS } from './offline-check.mjs'

function fakePage({ missing = [], noDownload = [] } = {}) {
  const visited = []
  let current = null
  return {
    visited,
    goto: async (url) => { visited.push(url) },
    click: async (sel) => {
      const kind = sel.match(/export-create-(\w+)/)?.[1]
      if (kind) current = kind
      if (missing.some((k) => sel.includes(k))) throw new Error(`Timeout waiting for ${sel}\nmore`)
    },
    waitForEvent: async () => (noDownload.includes(current) ? null : { path: async () => '/tmp/x' }),
    waitForSelector: async () => undefined,
  }
}

test('clickThroughExports generates the CV, register PDF and CSV on the demo data', async () => {
  assert.deepEqual(EXPORT_KINDS, ['cv', 'registerPdf', 'registerCsv'])
  const page = fakePage()
  assert.deepEqual(await clickThroughExports(page, 'http://127.0.0.1:1'), [])
  assert.deepEqual(page.visited, ['http://127.0.0.1:1/me/exports?seed=demo'])
})

test('clickThroughExports reports a missing button or a missing file per export', async () => {
  const problems = await clickThroughExports(fakePage({ missing: ['export-create-cv'], noDownload: ['registerCsv'] }), 'http://x')
  assert.equal(problems.length, 2)
  assert.match(problems[0], /^export cv: Timeout waiting for/)
  assert.ok(!problems[0].includes('more'), 'only the first line of the error')
  assert.match(problems[1], /^export registerCsv: no file was offered/)
})
