#!/usr/bin/env node
/* global document -- used inside functions that Playwright runs in the page */
/**
 * Screenshot every route × viewport of the built app into docs/screenshots/<set>/.
 *
 *   npm run build && npm run screenshots -- [--set phase1] [--routes scripts/screenshot-routes.json]
 *                                           [--viewport phone-portrait] [--port 4173]
 *
 * Inputs:
 *   scripts/screenshot-routes.json  { "routes": [{ "path": "/", "name": "home", "waitFor": "css selector (optional)" }] }
 *   scripts/viewports.json          { "<viewport name>": [width, height] }  (CSS px = Android dp)
 * Output:
 *   docs/screenshots/<set>/<name>--<viewport>.png  at deviceScaleFactor 2
 *   docs/screenshots/<set>/index.html                       contact sheet, inline CSS only
 *
 * The app has one light look, so there is one picture per route and viewport. Viewports run side by side.
 * Non-local network requests are blocked and counted; any attempt fails the run.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startPreview, isLocalRequest } from './lib/preview-server.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** Viewports captured at the same time. */
const PARALLEL = 3

export const FLAGS = ['set', 'routes', 'viewport', 'port']

/** Parse `--flag value`, `--flag=value` (and bare `--flag`) from argv. Exported for tests. */
export function parseArgs(argv) {
  const out = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith('--')) continue
    const eq = a.indexOf('=')
    if (eq > 2) { out[a.slice(2, eq)] = a.slice(eq + 1); continue }
    const key = a.slice(2)
    const next = argv[i + 1]
    if (next !== undefined && !next.startsWith('--')) { out[key] = next; i++ } else out[key] = true
  }
  return out
}

/** Every flag takes a value; a bare or unknown flag is a mistake worth stopping for. */
export function validateOptions(opts) {
  for (const [key, value] of Object.entries(opts)) {
    if (!FLAGS.includes(key)) throw new Error(`unknown flag --${key} (known: ${FLAGS.map((f) => `--${f}`).join(', ')})`)
    if (typeof value !== 'string' || value === '') throw new Error(`--${key} needs a value`)
  }
  if (opts.set !== undefined) assertSafeName(opts.set, '--set')
  if (opts.port !== undefined) {
    const port = Number(opts.port)
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`--port must be an integer 1–65535, got "${opts.port}"`)
  }
  return opts
}

/** Names become file and folder names: keep them to a portable slug (no "/", "..", spaces). */
export function assertSafeName(name, what) {
  if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(name) || name.includes('..')) {
    throw new Error(`${what} "${name}" must be 1–64 characters of letters, digits, ".", "_" or "-" (no path separators)`)
  }
  return name
}

/** Split a comma list, trimming blanks, e.g. "phone-portrait, tablet-landscape". */
export function splitList(value) {
  return String(value).split(',').map((v) => v.trim()).filter(Boolean)
}

/** `{today-9}` in a route path: the date that many days before today (UTC), as the demo data counts. */
export function withDates(path, now = Date.now()) {
  return path.replace(/\{today(?:-(\d+))?\}/g, (_, back) => new Date(now - Number(back ?? 0) * 86_400_000).toISOString().slice(0, 10))
}

/** Normalise a routes file into [{ path, name, waitFor }]; strings are allowed as shorthand. */
export function normaliseRoutes(json) {
  const list = Array.isArray(json) ? json : json?.routes
  if (!Array.isArray(list) || list.length === 0) throw new Error('routes file must contain a non-empty "routes" array')
  return list.map((r) => {
    const route = typeof r === 'string' ? { path: r } : r
    if (typeof route.path !== 'string' || !route.path.startsWith('/')) throw new Error(`route path must start with "/": ${JSON.stringify(r)}`)
    if (route.waitFor !== undefined && (typeof route.waitFor !== 'string' || route.waitFor.trim() === '')) throw new Error(`route "${route.path}": waitFor must be a non-empty CSS selector`)
    const derived = route.path === '/' ? 'home' : route.path.replace(/^\/+/, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase()
    const name = assertSafeName(route.name ?? (derived || 'route'), `route name for "${route.path}"`)
    return { path: route.path, name, waitFor: route.waitFor, isolated: route.isolated === true }
  }).map((route, i, all) => {
    if (all.findIndex((r) => r.name === route.name) !== i) throw new Error(`duplicate route name "${route.name}" (screenshots would overwrite each other); set "name" explicitly`)
    return route
  })
}

/** Normalise viewports JSON into [{ name, width, height }]. */
export function normaliseViewports(json) {
  const entries = Object.entries(json ?? {})
  if (entries.length === 0) throw new Error('viewports file must contain at least one viewport')
  return entries.map(([name, v]) => {
    assertSafeName(name, 'viewport name')
    const [width, height] = Array.isArray(v) ? v : [v?.width, v?.height]
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) throw new Error(`viewport "${name}" needs [width, height] integers`)
    return { name, width, height }
  })
}

export function fileNameFor(route, viewport) {
  return `${route.name}--${viewport.name}.png`
}

/** Build the contact sheet. Inline CSS only; images are relative so the folder can be moved or zipped. */
export function contactSheetHtml({ set, routes, viewports, shots }) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const rows = routes.map((route) => {
    const cells = viewports.map((vp) => {
      const file = fileNameFor(route, vp)
      const shot = shots.find((s) => s.file === file)
      const size = `${vp.width}×${vp.height}`
      if (!shot) return `<figure class="shot missing"><figcaption>${esc(vp.name)} <small>${size}</small>: not captured</figcaption></figure>`
      return `<figure class="shot"><a href="${esc(file)}"><img loading="lazy" src="${esc(file)}" alt="${esc(route.name)} ${esc(vp.name)}" width="${vp.width}" height="${vp.height}"></a><figcaption>${esc(vp.name)} <small>${size}</small>${shot.pageErrors ? `, ${shot.pageErrors} page error(s)` : ''}</figcaption></figure>`
    }).join('')
    return `<article class="route"><h2>${esc(route.name)} <code>${esc(route.path)}</code></h2><div class="shots">${cells}</div></article>`
  }).join('\n')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screenshots: ${esc(set)}</title>
<style>
  :root { color-scheme: light; }
  body { margin: 0; padding: 24px; font: 14px/1.4 system-ui, sans-serif; background: #EDF2FB; color: #0E1B3D; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  h1 + p { margin: 0 0 24px; color: #4A5878; }
  h2 { font-size: 16px; margin: 32px 0 8px; border-top: 1px solid #C9D5EA; padding-top: 16px; }
  code { color: #1447C8; font-family: ui-monospace, monospace; }
  small { color: #4A5878; font-weight: 400; }
  .shots { display: flex; flex-wrap: wrap; gap: 16px; }
  .shot { margin: 0; }
  .shot img { display: block; width: auto; height: auto; max-width: min(100%, 420px); max-height: 420px; border: 1px solid #C9D5EA; border-radius: 6px; background: #fff; }
  .shot figcaption { margin-top: 4px; color: #4A5878; }
  .missing figcaption { color: #8A4B00; }
</style>
</head>
<body>
<h1>Seafarer Assistant: screenshot set “${esc(set)}”</h1>
<p>${shots.length} screenshot(s) of ${routes.length} route(s) on ${viewports.length} viewport(s), device scale factor 2, demonstration data only</p>
${rows}
</body>
</html>
`
}

/** Apply the --viewport filter; unknown names are errors, not silent no-ops. */
export function selectRuns({ opts, viewportsAll }) {
  let viewports = viewportsAll
  if (typeof opts.viewport === 'string') {
    const wanted = splitList(opts.viewport)
    const unknown = wanted.filter((w) => !viewportsAll.some((v) => v.name === w))
    if (unknown.length || wanted.length === 0) throw new Error(`unknown viewport "${unknown.join(',') || opts.viewport}" (known: ${viewportsAll.map((v) => v.name).join(', ')})`)
    viewports = viewportsAll.filter((v) => wanted.includes(v.name))
  }
  return { viewports }
}

async function main() {
  const opts = validateOptions(parseArgs(process.argv.slice(2)))
  const set = typeof opts.set === 'string' ? opts.set : 'phase1'
  const routesFile = typeof opts.routes === 'string' ? opts.routes : join(ROOT, 'scripts', 'screenshot-routes.json')
  const port = Number(opts.port) || 4173
  const outDir = join(ROOT, 'docs', 'screenshots', set)

  const routesAll = normaliseRoutes(JSON.parse(readFileSync(routesFile, 'utf8')))
  const viewportsAll = normaliseViewports(JSON.parse(readFileSync(join(ROOT, 'scripts', 'viewports.json'), 'utf8')))
  const { viewports } = selectRuns({ opts, viewportsAll })
  const routes = routesAll

  if (!existsSync(join(ROOT, 'dist', 'index.html'))) throw new Error('dist/ not found. Run "npm run build" first.')
  mkdirSync(outDir, { recursive: true })

  const { chromium } = await import('playwright')
  const server = await startPreview({ port, root: ROOT })
  const { base } = server
  let browser
  const shots = []
  const blocked = new Set()
  try {
    browser = await chromium.launch()
    // A route marked "isolated" (its own seed, e.g. ?seed=fresh) gets a new browser context per shot,
    // because data persists per context and the first seed of a context wins.
    const openContext = async (vp) => {
      const context = await browser.newContext({ deviceScaleFactor: 2, isMobile: true, hasTouch: true, viewport: { width: vp.width, height: vp.height }, reducedMotion: 'reduce', locale: 'en-GB', timezoneId: 'UTC' })
      await context.route('**/*', (route) => {
        const url = route.request().url()
        if (isLocalRequest(url, base)) return route.continue()
        blocked.add(url)
        return route.abort('internetdisconnected')
      })
      const page = await context.newPage()
      const pageErrors = []
      page.on('pageerror', (e) => pageErrors.push(String(e)))
      return { context, page, pageErrors }
    }
    const shoot = async ({ page, pageErrors }, route, vp) => {
      const errorsBefore = pageErrors.length
      await page.goto(base + withDates(route.path), { waitUntil: 'networkidle' })
      if (route.waitFor) {
        try {
          await page.waitForSelector(route.waitFor, { timeout: 15_000 })
        } catch (err) {
          const debug = join(outDir, `FAILED-${route.name}--${vp.name}.png`)
          await page.screenshot({ path: debug }).catch(() => undefined)
          throw new Error(`${route.name} (${vp.name}) at ${page.url()}: ${err.message.split('\n')[0]} (see ${debug})`, { cause: err })
        }
      }
      await page.evaluate(() => document.fonts?.ready)
      await page.waitForTimeout(350)
      const file = fileNameFor(route, vp)
      await page.screenshot({ path: join(outDir, file), fullPage: false })
      shots.push({ file, route: route.name, viewport: vp.name, pageErrors: pageErrors.length - errorsBefore })
    }
    const runViewport = async (vp) => {
      const shared = await openContext(vp)
      for (const route of routes) {
        if (route.isolated) {
          const own = await openContext(vp)
          try {
            await shoot(own, route, vp)
          } finally {
            await own.context.close()
          }
        } else {
          await shoot(shared, route, vp)
        }
      }
      await shared.context.close()
    }
    // Each viewport has its own browser context, so they do not share data and can run at the same time.
    const queue = [...viewports]
    await Promise.all(
      Array.from({ length: Math.min(PARALLEL, queue.length) }, async () => {
        for (let vp = queue.shift(); vp; vp = queue.shift()) await runViewport(vp)
      }),
    )
  } finally {
    if (browser) await browser.close()
    server.stop()
  }

  writeFileSync(join(outDir, 'index.html'), contactSheetHtml({ set, routes, viewports, shots }))

  const errorShots = shots.filter((s) => s.pageErrors > 0)
  console.log(`screenshots: ${shots.length} written to docs/screenshots/${set}/ (${routes.length} route(s) × ${viewports.length} viewport(s))`)
  for (const s of shots) console.log(`  ${s.file}${s.pageErrors ? `  ⚠ ${s.pageErrors} page error(s)` : ''}`)
  console.log(`  contact sheet: docs/screenshots/${set}/index.html`)
  if (blocked.size) { console.error('✗ non-local network attempts (offline guarantee broken):\n  ' + [...blocked].join('\n  ')); process.exitCode = 1 }
  if (errorShots.length) { console.error(`✗ ${errorShots.length} screenshot(s) had page errors`); process.exitCode = 1 }
}

// Run only when executed directly (the helpers above are imported by tests).
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(`screenshots: ${e.message ?? e}`); process.exit(1) })
}
