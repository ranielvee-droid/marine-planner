#!/usr/bin/env node
/**
 * Offline guarantee check.
 *   --static   scan dist/ for resource loads that point off-device (CDNs, remote fonts, APIs)
 *   --dynamic  open the built app in Playwright, block every non-local request, fail on any attempt
 * No flag = both. Exit code 1 on any violation.
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs'
import { join, extname } from 'node:path'

const args = new Set(process.argv.slice(2))
const runStatic = args.has('--static') || args.size === 0
const runDynamic = args.has('--dynamic') || args.size === 0
const DIST = 'dist'

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

// Resource-load positions only (not every URL in a comment or error-message string).
const LOAD_PATTERNS = [
  /<(?:script|link|img|iframe|source|video|audio)\b[^>]*\b(?:src|href)\s*=\s*["']?(https?:)?\/\/[^"'\s>]+/gi,
  /url\(\s*["']?(https?:)?\/\/[^)"']+/gi,
  /@import\s+(?:url\()?\s*["'](https?:)?\/\/[^"']+/gi,
  /importScripts\(\s*["'](https?:)?\/\/[^"']+/gi,
  /\bfetch\(\s*["'`](https?:)?\/\/[^"'`]+/gi,
  /new\s+WebSocket\(\s*["'`]wss?:\/\//gi,
]
const ALLOW = [/^\/\/www\.w3\.org\//, /^https?:\/\/www\.w3\.org\//, /^https?:\/\/localhost/]

let violations = 0
if (runStatic) {
  if (!existsSync(DIST)) { console.error(`offline-check: ${DIST}/ not found. Run "npm run build" first.`); process.exit(2) }
  const files = walk(DIST).filter((f) => ['.html', '.js', '.css', '.mjs', '.svg', '.json', '.webmanifest'].includes(extname(f)))
  for (const f of files) {
    const text = readFileSync(f, 'utf8')
    for (const re of LOAD_PATTERNS) {
      for (const m of text.matchAll(re)) {
        const url = (m[0].match(/(https?:)?\/\/[^"'\s>)]+|wss?:\/\/[^"'\s>)]+/) || [''])[0]
        if (ALLOW.some((a) => a.test(url))) continue
        violations++
        console.error(`✗ ${f}: external resource load → ${m[0].slice(0, 160)}`)
      }
    }
  }
  console.log(violations ? `offline-check static: ${violations} violation(s)` : `offline-check static: OK (${files.length} files scanned)`)
}

if (runDynamic) {
  const { chromium } = await import('playwright')
  const { spawn } = await import('node:child_process')
  const port = 4173
  const base = `http://localhost:${port}`
  const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { stdio: 'ignore' })
  const waitFor = async () => {
    for (let i = 0; i < 60; i++) {
      try { const r = await fetch(base); if (r.ok) return } catch { /* not up yet */ }
      await new Promise((r) => setTimeout(r, 500))
    }
    throw new Error('preview server did not start')
  }
  try {
    await waitFor()
    const routesFile = 'scripts/screenshot-routes.json'
    const routes = existsSync(routesFile) ? JSON.parse(readFileSync(routesFile, 'utf8')).routes.map((r) => (typeof r === 'string' ? r : r.path)) : ['/']
    const browser = await chromium.launch()
    const context = await browser.newContext({ viewport: { width: 412, height: 915 } })
    const attempts = []
    await context.route('**/*', (route) => {
      const url = route.request().url()
      if (url.startsWith(base) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue()
      attempts.push(url)
      return route.abort('internetdisconnected')
    })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e)))
    for (const r of routes) {
      await page.goto(base + r, { waitUntil: 'networkidle' })
      await page.waitForTimeout(400)
    }
    await browser.close()
    if (attempts.length) { violations += attempts.length; console.error('✗ network attempts while offline:\n  ' + [...new Set(attempts)].join('\n  ')) }
    if (errors.length) { violations += errors.length; console.error('✗ page errors while offline:\n  ' + errors.join('\n  ')) }
    console.log(attempts.length || errors.length ? 'offline-check dynamic: FAILED' : `offline-check dynamic: OK (${routes.length} routes, 0 external requests)`)
  } finally {
    server.kill()
  }
}
process.exit(violations ? 1 : 0)
