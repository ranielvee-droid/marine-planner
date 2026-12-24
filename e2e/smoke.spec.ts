import { expect, test, type Page } from '@playwright/test'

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

test('first launch on the web boots to /onboarding when no person exists', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/')
  await expect(page).toHaveURL(/\/onboarding$/)
  await expect(page.getByTestId('onboarding-step-welcome')).toBeVisible()
  expectClean(w)
})

test('the app is always light, also when the phone is in dark mode or an older version stored Night red', async ({ page }) => {
  const w = await watch(page)
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.addInitScript(() => localStorage.setItem('sa.theme', 'night'))
  await page.goto('/?seed=demo')
  await expect(page.getByTestId('app-shell')).toBeVisible()
  // e2e is type-checked without the DOM lib, so the in-page code is passed as a string.
  const look = await page.evaluate<{ ground: string; text: string; scheme: string }>(`(() => {
    const cs = getComputedStyle(document.body)
    return { ground: cs.backgroundColor, text: cs.color, scheme: getComputedStyle(document.documentElement).colorScheme }
  })()`)
  expect(look.ground).toBe('rgb(237, 242, 251)')
  expect(look.scheme).toContain('light')
  expect(look.scheme).not.toContain('dark')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', /^#EDF2FB$/i)
  await expect(page.getByRole('radiogroup', { name: 'Theme' })).toHaveCount(0)
  expectClean(w)
})

test('phone: a bottom bar of five with the raised Navigation button; tablet: the sidebar', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/?seed=demo')
  await expect(page.getByTestId('app-shell')).toBeVisible()
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 }
  if (width < 600) {
    const bar = page.getByTestId('bottom-nav')
    await expect(bar).toBeVisible()
    await expect(page.getByTestId('sidebar')).toHaveCount(0)
    await expect(bar.getByRole('link')).toHaveCount(5)
    // The middle button is the third of five and stands above the bar's top edge.
    const centre = bar.getByRole('link').nth(2)
    await expect(centre).toHaveAccessibleName('Navigation')
    const button = await centre.locator('span').first().boundingBox()
    const label = await bar.getByRole('link').first().boundingBox()
    expect(button?.y ?? 0).toBeLessThan(label?.y ?? 0)
    // A detail screen has its own back button and no bar.
    await page.goto('/navigation/azimuth?seed=demo')
    await expect(page.getByTestId('app-shell')).toBeVisible()
    await expect(page.getByTestId('bottom-nav')).toHaveCount(0)
  } else {
    const sidebar = page.getByTestId('sidebar')
    await expect(sidebar).toBeVisible()
    await expect(page.getByTestId('bottom-nav')).toHaveCount(0)
    // Full sidebar with labels beside the icons from 960 x 600 dp, the narrow one below that.
    const box = await sidebar.boundingBox()
    expect(Math.round(box?.width ?? 0)).toBe(width >= 960 && height >= 600 ? 244 : 88)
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
