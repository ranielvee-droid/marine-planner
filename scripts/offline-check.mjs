#!/usr/bin/env node
/**
 * Offline guarantee check.
 *   --static   scan dist/ for resource loads that point off-device (CDNs, remote fonts, APIs)
 *   --dynamic  open the built app in Playwright, block every non-local request, fail on any attempt;
 *              visits every screenshot route, then clicks through the exports (CV PDF, register
 *              PDF and CSV on the demo data) so PDF/font generation is covered too
 *   --port=<n> preview port for --dynamic (default 4173)
 * No mode flag = both. Exit code 1 on any violation.
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs'
import { join, extname, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startPreview, isLocalRequest } from './lib/preview-server.mjs'
import { withDates } from './screenshots.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(ROOT, 'dist')

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

// Resource-load positions only (not every URL in a comment or error-message string).
const Q = `["'\`]`
const REMOTE = String.raw`(?:https?:)?\/\/[^"'\`\s>)]+`
export const LOAD_PATTERNS = [
  /<(?:script|link|img|iframe|source|video|audio|track|embed|object|form|use|image)\b[^>]*\b(?:src|href|xlink:href|data|action|poster|srcset)\s*=\s*["']?(https?:)?\/\/[^"'\s>]+/gi,
  /url\(\s*["']?(https?:)?\/\/[^)"']+/gi,
  /@import\s+(?:url\()?\s*["'](https?:)?\/\/[^"']+/gi,
  /<meta\b[^>]*http-equiv\s*=\s*["']?refresh[^>]*url\s*=\s*(https?:)?\/\/[^"'\s>]+/gi,
  new RegExp(String.raw`\b(?:importScripts|fetch|import|sendBeacon|new\s+(?:Worker|SharedWorker|EventSource|Request))\(\s*${Q}${REMOTE}`, 'gi'),
  new RegExp(String.raw`\.open\(\s*${Q}[A-Z]+${Q}\s*,\s*${Q}${REMOTE}`, 'gi'),
  new RegExp(String.raw`new\s+WebSocket\(\s*${Q}wss?:\/\/[^"'\`\s]+`, 'gi'),
]
// SVG/XML namespaces are identifiers, not loads; https://localhost is Capacitor's own origin.
export const ALLOW = [/^(?:https?:)?\/\/www\.w3\.org\//, /^(?:https?|wss?):\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)/]

/** Find off-device resource loads in one file's text. Returns [{ match, url }]. Exported for tests. */
export function scanText(text) {
  const hits = []
  for (const re of LOAD_PATTERNS) {
    for (const m of text.matchAll(re)) {
      const url = (m[0].match(/wss?:\/\/[^"'`\s>)]+|(?:https?:)?\/\/[^"'`\s>)]+/) || [''])[0]
      if (ALLOW.some((a) => a.test(url))) continue
      hits.push({ match: m[0].slice(0, 160), url })
    }
  }
  return hits
}

/** The exports the dynamic check generates while offline (ExportsScreen test ids). */
export const EXPORT_KINDS = ['cv', 'registerPdf', 'registerCsv']

/**
 * Generates every export on the demo data with the network blocked: create → options → result.
 * Returns a list of problems (a missing result or no download). Exported for tests of the flow names.
 */
export async function clickThroughExports(page, base, { timeout = 60_000 } = {}) {
  const problems = []
  await page.goto(base + '/me/exports?seed=demo', { waitUntil: 'networkidle' })
  for (const kind of EXPORT_KINDS) {
    try {
      await page.click(`[data-testid="export-create-${kind}"]`, { timeout })
      const download = page.waitForEvent('download', { timeout }).catch(() => null)
      await page.click('[data-testid="export-options-create"]', { timeout })
      await page.waitForSelector(`[data-testid="export-result-${kind}"]`, { timeout })
      const file = await download
      if (!file) problems.push(`export ${kind}: no file was offered`)
      else if (!(await file.path())) problems.push(`export ${kind}: the file is empty or missing`)
    } catch (err) {
      problems.push(`export ${kind}: ${String(err?.message ?? err).split('\n')[0]}`)
    }
  }
  return problems
}

async function main(args) {
  const portArg = [...args].find((a) => a.startsWith('--port='))
  const port = portArg ? Number(portArg.slice('--port='.length)) : 4173
  const modes = [...args].filter((a) => a !== portArg)
  for (const a of modes) if (a !== '--static' && a !== '--dynamic') throw new Error(`unknown argument "${a}" (use --static, --dynamic, --port=<n>)`)
  const runStatic = modes.includes('--static') || modes.length === 0
  const runDynamic = modes.includes('--dynamic') || modes.length === 0
  let violations = 0
  if (runStatic) {
    if (!existsSync(DIST)) { console.error('offline-check: dist/ not found. Run "npm run build" first.'); return 2 }
    const files = walk(DIST).filter((f) => ['.html', '.js', '.css', '.mjs', '.svg', '.json', '.webmanifest'].includes(extname(f)))
    for (const f of files) {
      for (const hit of scanText(readFileSync(f, 'utf8'))) {
        violations++
        console.error(`✗ ${f.slice(ROOT.length + 1)}: external resource load → ${hit.match}`)
      }
    }
    console.log(violations ? `offline-check static: ${violations} violation(s)` : `offline-check static: OK (${files.length} files scanned)`)
  }

  if (runDynamic) {
    const { chromium } = await import('playwright')
    const server = await startPreview({ port, root: ROOT })
    const { base } = server
    let browser
    try {
      const routesFile = join(ROOT, 'scripts', 'screenshot-routes.json')
      const routes = existsSync(routesFile) ? JSON.parse(readFileSync(routesFile, 'utf8')).routes.map((r) => withDates(typeof r === 'string' ? r : r.path)) : ['/']
      browser = await chromium.launch()
      const context = await browser.newContext({ viewport: { width: 412, height: 915 }, acceptDownloads: true })
      const attempts = []
      await context.route('**/*', (route) => {
        const url = route.request().url()
        if (isLocalRequest(url, base)) return route.continue()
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
      const exportProblems = await clickThroughExports(page, base)
      if (exportProblems.length) { violations += exportProblems.length; console.error('✗ exports while offline:\n  ' + exportProblems.join('\n  ')) }
      if (attempts.length) { violations += attempts.length; console.error('✗ network attempts while offline:\n  ' + [...new Set(attempts)].join('\n  ')) }
      if (errors.length) { violations += errors.length; console.error('✗ page errors while offline:\n  ' + errors.join('\n  ')) }
      console.log(
        attempts.length || errors.length || exportProblems.length
          ? 'offline-check dynamic: FAILED'
          : `offline-check dynamic: OK (${routes.length} routes and ${EXPORT_KINDS.length} exports, 0 external requests)`,
      )
    } finally {
      if (browser) await browser.close()
      server.stop()
    }
  }
  return violations ? 1 : 0
}

// Run only when executed directly (scanText is imported by tests).
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(new Set(process.argv.slice(2))).then(
    (code) => process.exit(code),
    (e) => { console.error(`offline-check: ${e?.message ?? e}`); process.exit(1) },
  )
}
