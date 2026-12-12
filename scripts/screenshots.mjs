#!/usr/bin/env node
/**
 * Screenshot every route × viewport × theme of the built app into docs/screenshots/<set>/.
 *
 *   npm run build && npm run screenshots -- [--set phase1] [--routes scripts/screenshot-routes.json]
 *                                           [--theme day|dark|night] [--viewport phone-portrait] [--port 4173]
 *
 * Inputs:
 *   scripts/screenshot-routes.json  { "routes": [{ "path": "/", "name": "home", "waitFor": "css selector (optional)" }] }
 *   scripts/viewports.json          { "<viewport name>": [width, height] }  (CSS px = Android dp)
 * Output:
 *   docs/screenshots/<set>/<name>--<viewport>--<theme>.png  at deviceScaleFactor 2
 *   docs/screenshots/<set>/index.html                       contact sheet, inline CSS only
 *
 * The theme is applied before the app loads (localStorage 'sa.theme' and <html data-theme>),
 * exactly like src/main.tsx does, so there is no flash and no UI interaction is needed.
 * Non-local network requests are blocked and counted; any attempt fails the run.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const THEMES = ['day', 'dark', 'night']

/** Parse `--flag value` pairs (and bare `--flag`) from argv. Exported for tests. */
export function parseArgs(argv) {
  const out = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith('--')) continue
    const key = a.slice(2)
    const next = argv[i + 1]
    if (next !== undefined && !next.startsWith('--')) { out[key] = next; i++ } else out[key] = true
  }
  return out
}

/** Normalise a routes file into [{ path, name, waitFor }]; strings are allowed as shorthand. */
export function normaliseRoutes(json) {
  const list = Array.isArray(json) ? json : json?.routes
  if (!Array.isArray(list) || list.length === 0) throw new Error('routes file must contain a non-empty "routes" array')
  return list.map((r) => {
    const route = typeof r === 'string' ? { path: r } : r
    if (typeof route.path !== 'string' || !route.path.startsWith('/')) throw new Error(`route path must start with "/": ${JSON.stringify(r)}`)
    const name = route.name ?? (route.path === '/' ? 'home' : route.path.replace(/^\//, '').replace(/[^a-z0-9]+/gi, '-').replace(/-+$/g, '').toLowerCase())
    return { path: route.path, name, waitFor: route.waitFor }
  })
}

/** Normalise viewports JSON into [{ name, width, height }]. */
export function normaliseViewports(json) {
  const entries = Object.entries(json ?? {})
  if (entries.length === 0) throw new Error('viewports file must contain at least one viewport')
  return entries.map(([name, v]) => {
    const [width, height] = Array.isArray(v) ? v : [v?.width, v?.height]
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) throw new Error(`viewport "${name}" needs [width, height] integers`)
    return { name, width, height }
  })
}

export function fileNameFor(route, viewport, theme) {
  return `${route.name}--${viewport.name}--${theme}.png`
}

/** Build the contact sheet. Inline CSS only; images are relative so the folder can be moved or zipped. */
export function contactSheetHtml({ set, routes, viewports, themes, shots }) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const rows = routes.map((route) => {
    const cells = viewports.map((vp) => {
      const imgs = themes.map((theme) => {
        const file = fileNameFor(route, vp, theme)
        const shot = shots.find((s) => s.file === file)
        if (!shot) return `<figure class="shot missing"><figcaption>${esc(theme)}: not captured</figcaption></figure>`
        return `<figure class="shot"><a href="${esc(file)}"><img loading="lazy" src="${esc(file)}" alt="${esc(route.name)} ${esc(vp.name)} ${esc(theme)}" width="${vp.width}" height="${vp.height}"></a><figcaption>${esc(theme)}${shot.pageErrors ? ` · ${shot.pageErrors} page error(s)` : ''}</figcaption></figure>`
      }).join('')
      return `<section class="viewport"><h3>${esc(vp.name)} <small>${vp.width}×${vp.height}</small></h3><div class="themes">${imgs}</div></section>`
    }).join('')
    return `<article class="route"><h2>${esc(route.name)} <code>${esc(route.path)}</code></h2>${cells}</article>`
  }).join('\n')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screenshots — ${esc(set)}</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; padding: 24px; font: 14px/1.4 system-ui, sans-serif; background: #0B1220; color: #E8EEF7; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  h1 + p { margin: 0 0 24px; color: #9AA7BD; }
  h2 { font-size: 16px; margin: 32px 0 8px; border-top: 1px solid #22304a; padding-top: 16px; }
  h3 { font-size: 13px; margin: 16px 0 8px; color: #9AA7BD; font-weight: 500; }
  code { color: #2BC4D6; font-family: ui-monospace, monospace; }
  small { color: #6b7a94; font-weight: 400; }
  .themes { display: flex; flex-wrap: wrap; gap: 16px; }
  .shot { margin: 0; }
  .shot img { display: block; width: auto; height: auto; max-width: min(100%, 420px); max-height: 420px; border: 1px solid #22304a; border-radius: 6px; background: #000; }
  .shot figcaption { margin-top: 4px; color: #9AA7BD; text-transform: capitalize; }
  .missing figcaption { color: #e0a84c; }
</style>
</head>
<body>
<h1>Seafarer Assistant — screenshot set “${esc(set)}”</h1>
<p>${shots.length} screenshot(s) · ${routes.length} route(s) × ${viewports.length} viewport(s) × ${themes.length} theme(s) · device scale factor 2 · demonstration data only</p>
${rows}
</body>
</html>
`
}

async function waitForServer(base, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(base); if (r.ok) return } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`preview server at ${base} did not start`)
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const set = typeof opts.set === 'string' ? opts.set : 'phase1'
  const routesFile = typeof opts.routes === 'string' ? opts.routes : join(ROOT, 'scripts', 'screenshot-routes.json')
  const port = Number(opts.port) || 4173
  const base = `http://localhost:${port}`
  const outDir = join(ROOT, 'docs', 'screenshots', set)

  const routesAll = normaliseRoutes(JSON.parse(readFileSync(routesFile, 'utf8')))
  const viewportsAll = normaliseViewports(JSON.parse(readFileSync(join(ROOT, 'scripts', 'viewports.json'), 'utf8')))
  const themes = typeof opts.theme === 'string' ? opts.theme.split(',') : THEMES
  for (const t of themes) if (!THEMES.includes(t)) throw new Error(`unknown theme "${t}" (expected ${THEMES.join('|')})`)
  const viewports = typeof opts.viewport === 'string' ? viewportsAll.filter((v) => opts.viewport.split(',').includes(v.name)) : viewportsAll
  if (viewports.length === 0) throw new Error(`no viewport matches "${opts.viewport}" (known: ${viewportsAll.map((v) => v.name).join(', ')})`)
  const routes = routesAll

  if (!existsSync(join(ROOT, 'dist', 'index.html'))) throw new Error('dist/ not found. Run "npm run build" first.')
  mkdirSync(outDir, { recursive: true })

  const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { cwd: ROOT, stdio: 'ignore' })
  const { chromium } = await import('playwright')
  let browser
  const shots = []
  const blocked = new Set()
  try {
    await waitForServer(base)
    browser = await chromium.launch()
    for (const theme of themes) {
      const context = await browser.newContext({ deviceScaleFactor: 2, isMobile: true, hasTouch: true, viewport: { width: 412, height: 915 }, reducedMotion: 'reduce', locale: 'en-GB', timezoneId: 'UTC' })
      await context.route('**/*', (route) => {
        const url = route.request().url()
        if (url.startsWith(base) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue()
        blocked.add(url)
        return route.abort('internetdisconnected')
      })
      // Same contract as src/main.tsx: the theme mirror in localStorage and data-theme on <html>.
      await context.addInitScript((t) => {
        try { localStorage.setItem('sa.theme', JSON.stringify(t)) } catch { /* storage unavailable */ }
        const apply = () => { if (document.documentElement) document.documentElement.dataset.theme = t }
        apply()
        document.addEventListener('DOMContentLoaded', apply)
      }, theme)
      const page = await context.newPage()
      const pageErrors = []
      page.on('pageerror', (e) => pageErrors.push(String(e)))
      for (const vp of viewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height })
        for (const route of routes) {
          const errorsBefore = pageErrors.length
          await page.goto(base + route.path, { waitUntil: 'networkidle' })
          if (route.waitFor) await page.waitForSelector(route.waitFor, { timeout: 15_000 })
          await page.evaluate(() => document.fonts?.ready)
          await page.waitForTimeout(350)
          const file = fileNameFor(route, vp, theme)
          await page.screenshot({ path: join(outDir, file), fullPage: false })
          shots.push({ file, route: route.name, viewport: vp.name, theme, pageErrors: pageErrors.length - errorsBefore })
        }
      }
      await context.close()
    }
  } finally {
    if (browser) await browser.close()
    server.kill()
  }

  writeFileSync(join(outDir, 'index.html'), contactSheetHtml({ set, routes, viewports, themes, shots }))

  const errorShots = shots.filter((s) => s.pageErrors > 0)
  console.log(`screenshots: ${shots.length} written to docs/screenshots/${set}/ (${routes.length} route(s) × ${viewports.length} viewport(s) × ${themes.length} theme(s))`)
  for (const s of shots) console.log(`  ${s.file}${s.pageErrors ? `  ⚠ ${s.pageErrors} page error(s)` : ''}`)
  console.log(`  contact sheet: docs/screenshots/${set}/index.html`)
  if (blocked.size) { console.error('✗ non-local network attempts (offline guarantee broken):\n  ' + [...blocked].join('\n  ')); process.exitCode = 1 }
  if (errorShots.length) { console.error(`✗ ${errorShots.length} screenshot(s) had page errors`); process.exitCode = 1 }
}

// Run only when executed directly (the helpers above are imported by tests).
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(`screenshots: ${e.message ?? e}`); process.exit(1) })
}
