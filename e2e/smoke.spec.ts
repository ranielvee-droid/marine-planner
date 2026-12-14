import { expect, test, type Page } from '@playwright/test'

/** The shell's three-way theme switch (app bar or rail, whichever is on screen): one tap to any theme. */
function themeRadio(page: Page, theme: 'day' | 'dark' | 'night') {
  const name = { day: /^Day( theme)?$/, dark: /^Dark( theme)?$/, night: /^Night red( theme)?$/ }[theme]
  return page.getByRole('radiogroup', { name: 'Theme' }).filter({ visible: true }).first().getByRole('radio', { name })
}

/**
 * App-shell smoke test against the production build (`vite preview`, see playwright.config.ts).
 * Run: npx playwright test --trace off --project=phone-portrait --project=tablet-landscape
 *
 * Every test also asserts: no console errors or page errors, and no request leaves localhost.
 */

interface Watch {
  consoleErrors: string[]
  external: string[]
}

async function watch(page: Page): Promise<Watch> {
  const result: Watch = { consoleErrors: [], external: [] }
  page.on('console', (message) => {
    if (message.type() === 'error') result.consoleErrors.push(message.text())
  })
  page.on('pageerror', (error) => result.consoleErrors.push(`pageerror: ${error.message}`))
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    const local = ['localhost', '127.0.0.1'].includes(url.hostname) || url.protocol === 'data:' || url.protocol === 'blob:'
    if (local) return route.continue()
    result.external.push(url.href)
    return route.abort()
  })
  return result
}

function expectClean(w: Watch): void {
  expect(w.consoleErrors, 'console errors').toEqual([])
  expect(w.external, 'non-localhost requests').toEqual([])
}

async function setTheme(page: Page, theme: 'day' | 'dark' | 'night'): Promise<void> {
  // Only before the first load: a reload must show what the app stored, not this preset.
  await page.addInitScript((t) => {
    try {
      if (sessionStorage.getItem('e2e.themePreset')) return
      sessionStorage.setItem('e2e.themePreset', '1')
      localStorage.setItem('sa.theme', t)
    } catch {
      // storage unavailable
    }
  }, theme)
}

test('first launch on the web boots to /onboarding when no person exists', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/')
  await expect(page).toHaveURL(/\/onboarding$/)
  await expect(page.getByTestId('onboarding-step-welcome')).toBeVisible()
  expectClean(w)
})

test('the one-tap theme switch sets data-theme day -> dark -> night', async ({ page }) => {
  const w = await watch(page)
  await setTheme(page, 'day')
  await page.goto('/?seed=demo')
  await expect(page.getByTestId('app-shell')).toBeVisible()
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-theme', 'day')
  await themeRadio(page, 'dark').click()
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await themeRadio(page, 'night').click()
  await expect(html).toHaveAttribute('data-theme', 'night')
  // Let the debounced database save run (300 ms), then check the choice survives a reload (persisted to the theme setting and its mirror).
  await page.waitForTimeout(600)
  await page.reload()
  await expect(page.getByTestId('app-shell')).toBeVisible()
  await expect(html).toHaveAttribute('data-theme', 'night')
  expectClean(w)
})

test('bottom tabs below 600 px, navigation rail from 600 px', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/?seed=demo')
  await expect(page.getByTestId('app-shell')).toBeVisible()
  const width = page.viewportSize()?.width ?? 0
  if (width < 600) {
    await expect(page.getByTestId('bottom-nav')).toBeVisible()
    await expect(page.getByTestId('nav-rail')).toHaveCount(0)
  } else {
    await expect(page.getByTestId('nav-rail')).toBeVisible()
    await expect(page.getByTestId('bottom-nav')).toHaveCount(0)
  }
  expectClean(w)
})

test('tabs navigate to the Planner (duty calendar) and the Navigation landing', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/?seed=demo')
  await expect(page.getByTestId('app-shell')).toBeVisible()
  await page.getByRole('link', { name: 'Planner' }).click()
  await expect(page).toHaveURL(/\/planner$/)
  await expect(page.getByTestId('planner-agenda')).toBeVisible()
  await page.getByRole('link', { name: 'Navigation' }).click()
  await expect(page).toHaveURL(/\/navigation$/)
  await expect(page.getByTestId('nav-disclaimer')).toBeVisible()
  expectClean(w)
})

test('entering Night is an instant cut and paints only red light', async ({ page }) => {
  const w = await watch(page)
  await setTheme(page, 'dark')
  await page.goto('/navigation?seed=demo')
  await expect(page.getByTestId('app-shell')).toBeVisible()
  // Dark -> Night (one tap); sample the next frames right after the tap: no cross-fade.
  // e2e is type-checked without the DOM lib, so the in-page code is passed as a string.
  const night = themeRadio(page, 'night')
  await expect(night).toBeVisible()
  const frames = await page.evaluate<string[]>(`(async () => {
    const bar = document.querySelector('[data-testid="top-bar"]')
    const radios = Array.from(document.querySelectorAll('[role="radiogroup"][aria-label="Theme"] [role="radio"]'))
    radios.find((b) => b.offsetParent !== null && /Night red/.test(b.getAttribute('aria-label') || b.textContent)).click()
    const out = []
    for (let i = 0; i < 4; i++) {
      await new Promise((r) => requestAnimationFrame(r))
      out.push(bar ? getComputedStyle(bar).backgroundColor : '')
    }
    return out
  })()`)
  expect(frames).toEqual(['rgb(0, 0, 0)', 'rgb(0, 0, 0)', 'rgb(0, 0, 0)', 'rgb(0, 0, 0)'])
  // Night rule 1: every computed colour on screen has G = B = 0.
  const leaks = await page.evaluate<string[]>(`(() => {
    const bad = []
    for (const el of Array.from(document.querySelectorAll('body *'))) {
      const cs = getComputedStyle(el)
      for (const prop of ['color', 'backgroundColor', 'borderTopColor', 'outlineColor', 'fill', 'stroke']) {
        const m = /rgba?\\(([^)]+)\\)/.exec(cs[prop])
        if (!m) continue
        const [, g, b, a = 1] = m[1].split(/[\\s,/]+/).filter(Boolean).map(Number)
        if (a > 0 && (g > 0 || b > 0)) bad.push(el.tagName + ' ' + prop + ' ' + cs[prop])
      }
    }
    return bad
  })()`)
  expect(leaks).toEqual([])
  expect(await page.locator('meta[name="theme-color"]').getAttribute('content')).toMatch(/^#0{3}(0{3})?$|^rgb\(0, 0, 0\)$/i)
  expectClean(w)
})
