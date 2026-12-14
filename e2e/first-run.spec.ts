import { readFile } from 'node:fs/promises'

import { expect, test, type Locator, type Page } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'

/** The shell's three-way theme switch (app bar or rail, whichever is on screen): one tap to any theme. */
function themeRadio(page: Page, theme: 'day' | 'dark' | 'night') {
  const name = { day: /^Day( theme)?$/, dark: /^Dark( theme)?$/, night: /^Night red( theme)?$/ }[theme]
  return page.getByRole('radiogroup', { name: 'Theme' }).filter({ visible: true }).first().getByRole('radio', { name })
}

/**
 * Whole first run against the production build (`vite preview`): onboarding with sample data,
 * theme toggles, the app lock with a PIN (wrong PIN, then the right one), a manual backup that
 * is downloaded and opened, and no request that leaves localhost at any point.
 * All data is fictional.
 */

const PIN = '730194'
const SHIP = 'M/V Example Carrier'
const PERSON = 'Sample Officer'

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

async function typePin(scope: Locator, pin: string): Promise<void> {
  for (const digit of pin) await scope.getByRole('button', { name: digit, exact: true }).click()
  await scope.getByTestId('pin-submit').click()
}

test('first run: onboarding, themes, PIN lock, backup download', async ({ page }) => {
  test.setTimeout(180_000)
  const w = await watch(page)
  const next = page.getByTestId('onboarding-next')

  // 1. Onboarding from a fresh install.
  await page.goto('/')
  await expect(page).toHaveURL(/\/onboarding$/)
  await expect(page.getByTestId('onboarding-step-welcome')).toBeVisible()
  await next.click()

  await expect(page.getByTestId('onboarding-step-profile')).toBeVisible()
  await page.getByLabel('Full name').fill(PERSON)
  await page.getByRole('radio', { name: 'Third Officer', exact: true }).click()
  await next.click()

  await expect(page.getByTestId('onboarding-step-ship')).toBeVisible()
  await page.getByLabel(/^Ship name/).fill(SHIP)
  await page.getByLabel('IMO number').fill('9074729')
  await expect(page.getByText('Check digit OK')).toBeVisible()
  await next.click()

  await expect(page.getByTestId('onboarding-step-contract')).toBeVisible()
  await page.getByRole('button', { name: 'Today', exact: true }).click()
  await page.getByRole('radio', { name: '6 months', exact: true }).click()
  await expect(page.getByTestId('planned-sign-off')).toContainText(/\d{1,2} [A-Z][a-z]{2} \d{4}/)
  await next.click()

  await expect(page.getByTestId('onboarding-step-watch')).toBeVisible()
  await page.getByRole('radio', { name: /4–8 watch/ }).click()
  await expect(page.getByRole('radio', { name: /4–8 watch/ })).toHaveAttribute('aria-checked', 'true')
  await next.click()

  await expect(page.getByTestId('onboarding-step-templates')).toBeVisible()
  await next.click()

  // Security: set a PIN (app lock on).
  await expect(page.getByTestId('onboarding-step-security')).toBeVisible()
  await page.getByTestId('onboarding-set-pin').click()
  const pinFlow = page.getByTestId('set-pin-flow')
  await expect(pinFlow).toBeVisible()
  await typePin(pinFlow, PIN)
  await typePin(pinFlow, PIN)
  await expect(pinFlow).toBeHidden()
  await next.click()

  await expect(page.getByTestId('onboarding-step-backup')).toBeVisible()
  await expect(next).toHaveText(/Finish/)
  await next.click()

  // 2. Home with the new profile.
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByTestId('app-shell')).toBeVisible()
  await expect(page.getByTestId('home-contract-days')).toBeVisible()

  // 3. Themes: the three-way switch reaches each theme in one tap, then back to where it started.
  const html = page.locator('html')
  const start = ((await html.getAttribute('data-theme')) ?? 'day') as 'day' | 'dark' | 'night'
  for (const theme of ['day', 'dark', 'night'] as const) {
    await themeRadio(page, theme).click()
    await expect(html).toHaveAttribute('data-theme', theme)
  }
  await themeRadio(page, start).click()
  await expect(html).toHaveAttribute('data-theme', start)

  // Ship tab shows what onboarding wrote.
  await page.getByRole('link', { name: 'Ship', exact: true }).first().click()
  await expect(page.getByTestId('ship-assignment')).toBeVisible()
  await expect(page.getByRole('textbox', { name: /Ship name|Name/ }).first()).toHaveValue(SHIP)

  // 4. A fresh load locks the app: wrong PIN first, then the right one.
  await page.waitForTimeout(700) // let the web database image reach storage (debounced)
  await page.goto('/backup')
  const lock = page.getByTestId('lock-panel-app')
  await expect(lock).toBeVisible()
  await typePin(lock, '000000')
  await expect(lock.getByTestId('pin-message')).toContainText(/Wrong PIN/)
  await typePin(lock, PIN)
  await expect(lock).toBeHidden()

  // 5. Back up now (no password), then download the file and open it.
  await expect(page.getByTestId('backup-hub')).toBeVisible()
  await page.getByTestId('backup-now').click()
  // The lock is on, so a backup asks for the PIN first.
  const gate = page.getByRole('dialog', { name: 'Enter your PIN to back up' })
  await expect(gate).toBeVisible()
  await typePin(gate, PIN)
  await expect(page.getByTestId('backup-now-sheet')).toBeVisible()
  await page.getByTestId('backup-now-submit').click()
  await expect(page.getByText(/Backup saved/)).toBeVisible()
  const rows = page.getByTestId('backup-row')
  await expect(rows.first()).toBeVisible()

  const downloadPromise = page.waitForEvent('download')
  await rows.first().getByRole('button', { name: /^Download / }).click()
  // Copying a backup off the device asks for the PIN as well.
  const shareGate = page.getByRole('dialog', { name: 'Enter your PIN to share this backup' })
  await expect(shareGate).toBeVisible()
  await typePin(shareGate, PIN)
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.seabak$/)
  const bytes = new Uint8Array(await readFile(await download.path()))
  const files = unzipSync(bytes)
  expect(Object.keys(files)).toEqual(expect.arrayContaining(['manifest.json', 'data.json']))
  const manifest = JSON.parse(strFromU8(files['manifest.json'] as Uint8Array)) as { counts?: Record<string, number> }
  expect(manifest.counts?.person).toBe(1)
  expect(manifest.counts?.ship).toBe(1)
  const data = strFromU8(files['data.json'] as Uint8Array)
  expect(data).toContain(SHIP)
  expect(data).toContain(PERSON)
  expect(data).not.toContain(PIN) // the PIN never goes into a backup

  expect(w.consoleErrors, 'console errors').toEqual([])
  expect(w.external, 'non-localhost requests').toEqual([])
})
