#!/usr/bin/env node
/**
 * Seafarer Assistant — icon, splash and notification-icon generator.
 *
 * One source of truth (the BRAND constants and the MARK geometry below) produces:
 *   assets/icon-only.svg|png          1024×1024  full-bleed blue + mark      (legacy launcher icon)
 *   assets/icon-foreground.svg|png    1024×1024  mark on transparent         (adaptive icon foreground)
 *   assets/icon-background.svg|png    1024×1024  blue gradient               (adaptive icon background)
 *   assets/splash.svg|png             2732×2732  mark centred on blue
 *   public/icon.svg                   favicon / web icon
 *   android/app/src/main/res/drawable/ic_stat_notify.xml   white 24 dp vector for notifications
 *   android/app/src/main/res/values/ic_launcher_background.xml
 * then runs `@capacitor/assets` to fill android/app/src/main/res (mipmaps + splash drawables).
 * If capacitor-assets cannot run (e.g. sharp has no native binary for the host), the same
 * files are generated here with Playwright instead (fallback path). The app has one light look, so any
 * night variants the generator writes are removed again.
 *
 * Flags:
 *   --fallback   skip capacitor-assets and always use the Playwright generator (`npm run icons` does: capacitor-assets
 *                insets the adaptive background, which shows bare edges when a launcher moves the layers)
 *   --svg-only   write the SVG sources and vector drawables, render nothing
 *
 * Usage: npm run icons
 */
import { mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync, unlinkSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const ASSETS = join(ROOT, 'assets')
const RES = join(ROOT, 'android', 'app', 'src', 'main', 'res')
const args = new Set(process.argv.slice(2))

// ---------------------------------------------------------------------------
// Brand: mirrors src/design/tokens.css (--color-accent and the hero gradient) and src/app/AppMark.tsx
// ---------------------------------------------------------------------------
export const BRAND = {
  blue: '#1D5BF0',
  blueTop: '#2563F2',
  blueDeep: '#1238B5',
  white: '#FFFFFF',
}

// ---------------------------------------------------------------------------
// The mark: a bearing ring with four cardinal ticks and a compass needle,
// drawn in a 100×100 unit space centred on (50,50). Everything else is a
// scaled placement of this group.
// ---------------------------------------------------------------------------
const MARK = {
  ring: { r: 30, stroke: 6 },
  // cardinal ticks from radius 37 to 45 (clear of the ring, inside the 100 box)
  ticks: 'M50 5 L50 13 M50 87 L50 95 M5 50 L13 50 M87 50 L95 50',
  needleNorth: 'M50 26 L57 50 L43 50 Z',
  needleSouth: 'M50 74 L57 50 L43 50 Z',
}

/** SVG fragment of the mark in its 100-unit space. `mono` = single colour (for notification icon). */
function markGroup({ ring, ticks, needleNorth, needleSouth, southOpacity = 1 }) {
  return [
    `<circle cx="50" cy="50" r="${MARK.ring.r}" fill="none" stroke="${ring}" stroke-width="${MARK.ring.stroke}"/>`,
    `<path d="${MARK.ticks}" stroke="${ticks}" stroke-width="${MARK.ring.stroke}" stroke-linecap="round" fill="none"/>`,
    `<path d="${MARK.needleNorth}" fill="${needleNorth}"/>`,
    `<path d="${MARK.needleSouth}" fill="${needleSouth}" fill-opacity="${southOpacity}"/>`,
  ].join('\n    ')
}

const brandMark = () => markGroup({ ring: BRAND.white, ticks: BRAND.white, needleNorth: BRAND.white, needleSouth: BRAND.white, southOpacity: 0.55 })

/** The hero gradient of the app, top left to bottom right. */
const GRADIENT_DEF = `<defs><linearGradient id="g" x1="0.15" y1="0" x2="0.75" y2="1"><stop offset="0" stop-color="${BRAND.blueTop}"/><stop offset="0.4" stop-color="${BRAND.blue}"/><stop offset="1" stop-color="${BRAND.blueDeep}"/></linearGradient></defs>`
const GRADIENT = 'url(#g)'

/**
 * Place the mark so that its 100-unit box covers `fraction` of a `size` canvas.
 * `extra` is additional SVG drawn before the mark (backgrounds).
 */
function svgDocument({ size, fraction, background, markSvg, rx = 0 }) {
  const box = size * fraction
  const offset = (size - box) / 2
  const scale = box / 100
  const bg = background ? `${background === GRADIENT ? GRADIENT_DEF : ''}<rect width="${size}" height="${size}" rx="${rx}" fill="${background}"/>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  ${bg}
  <g transform="translate(${offset} ${offset}) scale(${scale})">
    ${markSvg}
  </g>
</svg>
`
}

// Source documents. `fraction` choices: the legacy icon has no mask so the mark can
// use ~64% of the tile; the adaptive foreground is later inset by 16.7% on each side
// (capacitor-assets does this), so its full 1024 box is the visible 72 dp disc and the
// mark stays inside the central two-thirds of it; the splash mark is ~190 dp on a phone.
const SOURCES = {
  'icon-only': { size: 1024, fraction: 0.8, background: GRADIENT, transparent: false },
  'icon-foreground': { size: 1024, fraction: 0.74, background: null, transparent: true },
  'icon-background': { size: 1024, fraction: 0, background: GRADIENT, transparent: false, empty: true },
  splash: { size: 2732, fraction: 0.3, background: BRAND.blue, transparent: false },
}

function sourceSvg(name) {
  const s = SOURCES[name]
  if (s.empty) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s.size} ${s.size}" width="${s.size}" height="${s.size}">\n  ${GRADIENT_DEF}<rect width="${s.size}" height="${s.size}" fill="${s.background}"/>\n</svg>\n`
  return svgDocument({ size: s.size, fraction: s.fraction, background: s.background, markSvg: brandMark() })
}

/** Favicon: 64 px rounded tile. */
function faviconSvg() {
  return svgDocument({ size: 64, fraction: 0.82, background: GRADIENT, markSvg: brandMark(), rx: 19 })
    .replace('<svg ', '<svg role="img" aria-label="Seafarer Assistant" ')
}

/** Notification small icon: Android renders it as an alpha mask, so pure white only. */
function notificationVectorXml() {
  const ring = MARK.ring
  const r = ring.r
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Generated by scripts/make-icons.mjs. Monochrome (white on transparent): Android uses only the alpha and tints it
     with LocalNotifications.iconColor. No theme-attribute tint, because the system UI inflates it outside the app theme. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="100"
    android:viewportHeight="100">
    <!-- Material keeps notification glyphs inside a 20 dp live area of the 24 dp icon. -->
    <group android:pivotX="50" android:pivotY="50" android:scaleX="0.84" android:scaleY="0.84">
    <path
        android:fillColor="#00000000"
        android:strokeColor="#FFFFFFFF"
        android:strokeWidth="${ring.stroke + 2}"
        android:pathData="M${50 - r},50 a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0" />
    <path
        android:fillColor="#00000000"
        android:strokeColor="#FFFFFFFF"
        android:strokeWidth="${ring.stroke + 2}"
        android:strokeLineCap="round"
        android:pathData="${MARK.ticks.replace(/ L/g, 'L').replace(/ M/g, 'M')}" />
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="${MARK.needleNorth.replace(/ L/g, 'L')} ${MARK.needleSouth.replace(/ L/g, 'L')}" />
    </group>
</vector>
`
}

// ---------------------------------------------------------------------------
// Step 1: write vector sources
// ---------------------------------------------------------------------------
mkdirSync(ASSETS, { recursive: true })
for (const name of Object.keys(SOURCES)) writeFileSync(join(ASSETS, `${name}.svg`), sourceSvg(name))
writeFileSync(join(ROOT, 'public', 'icon.svg'), faviconSvg())
mkdirSync(join(RES, 'drawable'), { recursive: true })
writeFileSync(join(RES, 'drawable', 'ic_stat_notify.xml'), notificationVectorXml())
writeFileSync(
  join(RES, 'values', 'ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>\n<!-- Generated by scripts/make-icons.mjs -->\n<resources>\n    <color name="ic_launcher_background">${BRAND.blue}</color>\n</resources>\n`,
)
console.log('icons: wrote SVG sources, public/icon.svg, drawable/ic_stat_notify.xml')
if (args.has('--svg-only')) process.exit(0)

// ---------------------------------------------------------------------------
// Step 2: rasterise with Playwright (Chromium's SVG renderer, 1 CSS px = 1 device px)
// ---------------------------------------------------------------------------
const { chromium } = await import('playwright')
const browser = await chromium.launch()
const context = await browser.newContext({ deviceScaleFactor: 1, viewport: { width: 64, height: 64 } })
const page = await context.newPage()

/** Render an SVG document string to a PNG buffer at exactly width×height. */
async function renderSvg(svg, width, height, transparent) {
  await page.setViewportSize({ width, height })
  const bg = transparent ? 'transparent' : BRAND.blue
  await page.setContent(
    `<!doctype html><html><head><style>html,body{margin:0;padding:0;background:${bg};overflow:hidden}svg{display:block}</style></head><body>${svg}</body></html>`,
    { waitUntil: 'load' },
  )
  return page.screenshot({ type: 'png', omitBackground: transparent, clip: { x: 0, y: 0, width, height } })
}

/** The splash scaled to any rectangle: the mark stays centred and the blue fills (CENTER_CROP semantics). */
function splashSvgFor(width, height) {
  const s = SOURCES.splash
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${s.size} ${s.size}" preserveAspectRatio="xMidYMid slice">
  <rect width="${s.size}" height="${s.size}" fill="${BRAND.blue}"/>
  ${sourceSvg('splash').replace(/^[\s\S]*?<g /, '<g ').replace(/<\/svg>\s*$/, '')}
</svg>`
}

const written = []
for (const [name, s] of Object.entries(SOURCES)) {
  const png = await renderSvg(sourceSvg(name), s.size, s.size, s.transparent)
  const out = join(ASSETS, `${name}.png`)
  writeFileSync(out, png)
  written.push(out)
}
console.log(`icons: rendered ${written.length} PNG sources into assets/`)

// ---------------------------------------------------------------------------
// Step 3: Android resources — capacitor-assets first, Playwright fallback
// ---------------------------------------------------------------------------
const MANIFEST = join(ROOT, 'android', 'app', 'src', 'main', 'AndroidManifest.xml')
let path = 'capacitor-assets'

function runCapacitorAssets() {
  // capacitor-assets rewrites the manifest's icon attributes (already correct) and may
  // reformat the file while doing so; keep our hand-maintained manifest byte-for-byte.
  const manifestBackup = readFileSync(MANIFEST)
  const bin = join(ROOT, 'node_modules', '.bin', 'capacitor-assets')
  const res = spawnSync(
    bin,
    [
      'generate', '--android', '--assetPath', 'assets',
      '--iconBackgroundColor', BRAND.blue, '--iconBackgroundColorDark', BRAND.blue,
      '--splashBackgroundColor', BRAND.blue, '--splashBackgroundColorDark', BRAND.blue,
    ],
    { cwd: ROOT, stdio: 'inherit', env: { ...process.env, CI: '1' } },
  )
  writeFileSync(MANIFEST, manifestBackup)
  return res.status === 0 && !res.error
}

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }
// Splash drawable templates mirror what @capacitor/assets writes (width × height in px).
const SPLASHES = {
  drawable: [480, 320],
  'drawable-land-mdpi': [480, 320], 'drawable-land-hdpi': [800, 480], 'drawable-land-xhdpi': [1280, 720],
  'drawable-land-xxhdpi': [1600, 960], 'drawable-land-xxxhdpi': [1920, 1280],
  'drawable-port-mdpi': [320, 480], 'drawable-port-hdpi': [480, 800], 'drawable-port-xhdpi': [720, 1280],
  'drawable-port-xxhdpi': [960, 1600], 'drawable-port-xxxhdpi': [1280, 1920],
}

async function generateAndroidWithPlaywright() {
  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`
  mkdirSync(join(RES, 'mipmap-anydpi-v26'), { recursive: true })
  writeFileSync(join(RES, 'mipmap-anydpi-v26', 'ic_launcher.xml'), adaptiveXml)
  writeFileSync(join(RES, 'mipmap-anydpi-v26', 'ic_launcher_round.xml'), adaptiveXml)
  for (const [density, factor] of Object.entries(DENSITIES)) {
    const dir = join(RES, `mipmap-${density}`)
    mkdirSync(dir, { recursive: true })
    const legacy = Math.round(48 * factor)
    const grid = Math.round(108 * factor)
    // Legacy launcher (API 24–25): rounded tile, and a circular variant.
    writeFileSync(join(dir, 'ic_launcher.png'), await renderSvg(svgDocument({ size: legacy, fraction: 0.8, background: GRADIENT, markSvg: brandMark(), rx: legacy * 0.2 }), legacy, legacy, true))
    writeFileSync(join(dir, 'ic_launcher_round.png'), await renderSvg(svgDocument({ size: legacy, fraction: 0.8, background: GRADIENT, markSvg: brandMark(), rx: legacy / 2 }), legacy, legacy, true))
    // Adaptive layers on the 108 dp grid: the mark sits inside the 66 dp safe disc (0.66 × 0.66 of the grid).
    writeFileSync(join(dir, 'ic_launcher_foreground.png'), await renderSvg(svgDocument({ size: grid, fraction: 0.74 * 0.66, background: null, markSvg: brandMark() }), grid, grid, true))
    writeFileSync(join(dir, 'ic_launcher_background.png'), await renderSvg(sourceSvg('icon-background').replace(/1024/g, String(grid)), grid, grid, false))
  }
  for (const [dir, [w, h]] of Object.entries(SPLASHES)) {
    mkdirSync(join(RES, dir), { recursive: true })
    writeFileSync(join(RES, dir, 'splash.png'), await renderSvg(splashSvgFor(w, h), w, h, false))
  }
}

if (args.has('--fallback') || !runCapacitorAssets()) {
  path = 'playwright-fallback'
  if (!args.has('--fallback')) console.warn('icons: capacitor-assets failed; generating Android resources with Playwright instead')
  await generateAndroidWithPlaywright()
}

// One light look: Android must not pick a night variant of the splash in system dark mode.
for (const dir of readdirSync(RES).filter((name) => /^drawable(-(land|port))?-night(-\w+)?$/.test(name))) rmSync(join(RES, dir), { recursive: true })

// The Android template ships placeholder vector drawables under drawable/ and drawable-v24/
// that are not referenced once the mipmap set exists; remove them so there is one icon source.
for (const stale of ['drawable-v24/ic_launcher_foreground.xml', 'drawable/ic_launcher_background.xml']) {
  const p = join(RES, stale)
  if (existsSync(p)) unlinkSync(p)
}

await browser.close()

// ---------------------------------------------------------------------------
// Step 4: verify
// ---------------------------------------------------------------------------
const expected = [
  ...Object.keys(DENSITIES).flatMap((d) => ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png', 'ic_launcher_background.png'].map((f) => `mipmap-${d}/${f}`)),
  'mipmap-anydpi-v26/ic_launcher.xml', 'mipmap-anydpi-v26/ic_launcher_round.xml',
  'drawable/ic_stat_notify.xml',
  ...Object.keys(SPLASHES).map((d) => `${d}/splash.png`),
]
const missing = expected.filter((rel) => !existsSync(join(RES, rel)))
if (missing.length) {
  console.error('icons: missing generated resources:\n  ' + missing.join('\n  '))
  process.exit(1)
}
console.log(`icons: OK — Android resources generated via ${path} (${expected.length} files verified)`)
