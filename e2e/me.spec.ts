import { expect, test, type Page } from '@playwright/test'

import { sampleSaved } from './sampleSaved'

/**
 * Me section end to end, against the production build (`vite preview`, see playwright.config.ts):
 * profile autosave survives a reload, next of kin, bank masking, manual sea service, home leave.
 * Every test also asserts: no console errors or page errors, and no request leaves localhost.
 *   npx playwright test e2e/me.spec.ts --project=phone-portrait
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

const NUMBER = '000123456789'

/** Picks a date in an open DateField sheet by typing it (the sheet's DeX entry), then "Set date". */
async function setDate(page: Page, fieldTestId: string, ymd: string): Promise<void> {
  const dialogs = page.getByRole('dialog')
  const before = await dialogs.count()
  await page.getByTestId(fieldTestId).getByRole('button').first().click()
  await expect(dialogs).toHaveCount(before + 1)
  const dialog = dialogs.last()
  await dialog.getByLabel('Or type a date').fill(ymd)
  await dialog.getByRole('button', { name: 'Set date' }).click()
  await expect(dialogs).toHaveCount(before)
}

test('Me: profile, next of kin, bank masking, sea service and home leave', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/me?seed=demo')
  await expect(page.getByTestId('me-service-total')).toBeVisible()
  const totalBefore = Number(await page.getByTestId('me-service-total').locator('span').first().innerText().then((s) => s.replace(/\D/g, '')))

  await sampleSaved(page)

  // Profile: edit a field, reload, still there.
  await page.goto('/me/profile')
  const place = page.getByTestId('me-field-placeOfBirth')
  await place.fill('Another Sample Town')
  await place.blur()
  await page.waitForTimeout(800)
  await page.reload()
  await expect(page.getByTestId('me-field-placeOfBirth')).toHaveValue('Another Sample Town')

  // Next of kin: add one.
  await page.goto('/me/next-of-kin')
  await page.getByTestId('me-kin-add').click()
  await page.getByTestId('me-kin-sheet-name').fill('Second Sample Contact')
  await page.getByTestId('me-kin-sheet-name').blur()
  await page.getByTestId('me-kin-sheet-phone').fill('+63 900 000 0002')
  await page.getByTestId('me-kin-sheet-phone').blur()
  await page.waitForTimeout(600)
  await page.getByTestId('me-kin-sheet-done').click()
  await expect(page.getByTestId('me-kin-card')).toHaveCount(2)
  await expect(page.getByRole('link', { name: /Call Second Sample Contact/ })).toHaveAttribute('href', 'tel:+639000000002')

  // Bank: masked (not in the page), reveal, re-mask.
  await page.goto('/me/bank')
  await expect(page.getByTestId('me-bank-card')).toBeVisible()
  expect(await page.content()).not.toContain(NUMBER)
  await page.getByRole('button', { name: /Show account number/ }).click()
  await expect(page.getByTestId('me-bank-number')).toContainText(NUMBER)
  await page.getByRole('button', { name: /Hide account number/ }).click()
  await expect(page.getByTestId('me-bank-number')).toContainText('•••• 6789')
  expect(await page.content()).not.toContain(NUMBER)

  // Sea service: add a manual entry; the total changes.
  await page.goto('/me/sea-service')
  await expect(page.getByTestId('me-service-total')).toBeVisible()
  await page.getByTestId('me-service-add').click()
  await page.getByTestId('me-entry-sheet-vesselName').fill('MV Added Sample')
  await page.getByTestId('me-entry-sheet-vesselName').blur()
  await page.getByTestId('me-entry-sheet-rank').fill('Third Officer')
  await page.getByTestId('me-entry-sheet-rank').blur()
  await setDate(page, 'me-entry-sheet-signOnDate', '2020-01-01')
  await setDate(page, 'me-entry-sheet-signOffDate', '2020-01-30')
  await page.getByTestId('me-entry-sheet-done').click()
  await expect(page.getByTestId('me-service-total')).toContainText(String(totalBefore + 30))
  await expect(page.getByTestId('me-service-list').getByText('MV Added Sample')).toBeVisible()

  // Home leave: set a target joining date.
  await page.goto('/me/contract')
  await expect(page.getByTestId('me-leave')).toBeVisible()
  const leaveEnd = await page.getByTestId('me-leave-end').getAttribute('data-value')
  expect(leaveEnd).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  const joiningDate = new Date(`${leaveEnd}T00:00:00Z`)
  joiningDate.setUTCDate(joiningDate.getUTCDate() + 10)
  const joining = joiningDate.toISOString().slice(0, 10)
  await setDate(page, 'me-leave-joining', joining)
  await expect(page.getByTestId('me-leave-joining')).toHaveAttribute('data-value', joining)
  // The web build writes the database to IndexedDB shortly after each change.
  await page.waitForTimeout(800)
  await page.reload()
  await expect(page.getByTestId('me-leave-joining')).toHaveAttribute('data-value', joining)

  expectClean(w)
})
