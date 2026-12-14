import { expect, test, type Locator, type Page } from '@playwright/test'

/**
 * Inspection checklists and ship certificates (Phase 3) against the production build: run the weekly
 * LSA check with one defect, resume a started run after a reload, mark a survey done, and add a
 * certificate from a preset. Every test also asserts no console errors and no request leaving localhost.
 *
 *   npx playwright test e2e/ship-checks.spec.ts --trace off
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

/** Opens a DateField inside `container` and types the date in the picker sheet. */
async function pickDate(page: Page, container: Locator, ymd: string): Promise<void> {
  await container.getByRole('button').first().click()
  const dialog = page.getByRole('dialog').last()
  await dialog.getByRole('textbox', { name: 'Or type a date' }).fill(ymd)
  await dialog.getByRole('button', { name: 'Set date' }).click()
  await expect(page.getByRole('textbox', { name: 'Or type a date' })).toHaveCount(0)
}

function checklistRow(page: Page, title: string): Locator {
  return page.getByTestId('checklist-row').filter({ hasText: title })
}

function runLine(page: Page, text: string): Locator {
  return page.getByTestId('run-line').filter({ hasText: text })
}

test('run the weekly LSA check: mark all OK, one defect with a note, save; the record and the defect exist', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/ship/checklists?seed=demo')
  await expect(page.getByTestId('checklists-list')).toBeVisible()

  // The due checklist comes first, and Weekly LSA is in the list with its next due as a placard.
  await expect(page.getByTestId('checklist-row').first()).toHaveAttribute('data-due', 'overdue')
  const row = checklistRow(page, 'Weekly LSA inspection')
  const templateId = await row.getAttribute('data-template-id')
  expect(templateId).toBeTruthy()
  await row.click()
  await expect(page.getByTestId('checklist-detail')).toHaveAttribute('data-template-id', templateId as string)
  await page.getByTestId('checklist-run').click()

  const run = page.getByTestId('checklist-run')
  await expect(run).toHaveAttribute('data-template-id', templateId as string)
  await expect(page.getByTestId('run-progress')).toContainText('0 of 10 checked')

  // One tap fills every line (Parkinson), then the exception.
  await page.getByTestId('run-all-ok').click()
  await expect(page.getByTestId('run-progress')).toContainText('10 of 10 checked')
  const liferafts = runLine(page, 'Liferafts:')
  await liferafts.getByRole('radio', { name: 'Defect' }).click()
  await expect(liferafts).toHaveAttribute('data-result', 'defect')

  // A defect asks for a note: saving without one points at it.
  await page.getByTestId('run-save').click()
  await expect(page.getByTestId('run-errors')).toContainText('1 defect needs a description.')
  const note = 'Sample defect: starboard liferaft lashing frayed near the slip.'
  await liferafts.getByTestId('run-defect-note').fill(note)
  await expect(page.getByTestId('run-by')).toHaveValue('Sample Officer')
  await page.getByTestId('run-save').click()

  // The record opens with its defect.
  await expect(page).toHaveURL(/\/ship\/checklists\/records\/[^/?]+/, { timeout: 10_000 })
  const record = page.getByTestId('checklist-record')
  await expect(record).toBeVisible()
  await expect(page.getByTestId('record-counts')).toContainText('1 defect')
  await expect(page.getByTestId('record-counts')).toContainText('9 OK')
  await expect(page.getByTestId('record-line').filter({ hasText: 'Liferafts:' })).toHaveAttribute('data-result', 'defect')
  const defect = page.getByTestId('record-defect-row').filter({ hasText: note })
  await expect(defect).toBeVisible()

  // The defect is an entry of its own, linked from the record.
  await defect.click()
  await expect(page).toHaveURL(/\/ship\/defects\/[^/?]+/)
  await expect(page.getByText(note).first()).toBeVisible()

  // Back on the list (a fresh load: give the web database image a moment to reach storage first),
  // Weekly LSA was run today and is no longer due.
  await page.waitForTimeout(1000)
  await page.goto('/ship/checklists')
  await expect(checklistRow(page, 'Weekly LSA inspection')).toHaveAttribute('data-due', 'ok')
  expectClean(w)
})

test('a started run is kept as a draft and resumes after a reload', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/ship/checklists?run=lsa_monthly&seed=demo')
  const run = page.getByTestId('checklist-run')
  await expect(run).toBeVisible()
  await expect(page.getByTestId('run-progress')).toContainText('0 of 13 checked')

  const lines = page.getByTestId('run-line')
  await lines.nth(0).getByRole('radio', { name: 'OK' }).click()
  await lines.nth(1).getByRole('radio', { name: 'N/A' }).click()
  await expect(page.getByTestId('run-progress')).toContainText('2 of 13 checked')
  // The draft saves itself; give the database image a moment to reach storage before reloading.
  await expect(run.getByText('Saved', { exact: true })).toBeVisible()
  await page.waitForTimeout(1000)

  await page.reload()
  await expect(page.getByTestId('run-resumed')).toBeVisible()
  await expect(page.getByTestId('run-progress')).toContainText('2 of 13 checked')
  await expect(lines.nth(0)).toHaveAttribute('data-result', 'ok')
  await expect(lines.nth(1)).toHaveAttribute('data-result', 'na')

  // The list shows the run as started, with Continue.
  await page.goto('/ship/checklists')
  await expect(checklistRow(page, 'Monthly LSA inspection').getByTestId('checklist-row-started')).toBeVisible()
  expectClean(w)
})

test('mark the open survey window of a ship certificate done', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/ship/certificates?seed=demo')
  await expect(page.getByTestId('ship-certs-list')).toBeVisible()

  // "Needs attention" first: Safety Equipment is there because its annual window is open.
  const attention = page.getByTestId('ship-cert-group-attention')
  await expect(attention).toBeVisible()
  const row = attention.getByTestId('ship-cert-row').filter({ hasText: 'Safety Equipment' })
  await expect(row.getByTestId('ship-cert-row-window')).toHaveAttribute('data-window', 'open')
  await row.click()

  const detail = page.getByTestId('ship-cert-detail')
  await expect(detail).toBeVisible()
  const open = detail.locator('[data-testid="survey-window"][data-status="open"]')
  await expect(open).toHaveCount(1)
  const index = await open.getAttribute('data-index')
  await open.getByTestId('survey-mark-done').click()
  await page.getByTestId('survey-mark-submit').click()

  const window = detail.locator(`[data-testid="survey-window"][data-index="${index}"]`)
  await expect(window).toHaveAttribute('data-status', 'done')
  await expect(window).toContainText('Survey done')
  expectClean(w)
})

test('add a ship certificate from a preset', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/ship/certificates?seed=demo')
  await expect(page.getByTestId('ship-certs-list')).toBeVisible()
  await page.getByTestId('ship-cert-add').click()

  const form = page.getByTestId('ship-cert-create')
  await expect(form).toBeVisible()
  await form.getByTestId('ship-cert-create-type').getByRole('button').first().click()
  await page.getByRole('radio', { name: 'Ballast Water Management' }).click()
  await form.getByTestId('ship-cert-create-number').fill('BWM-DEMO-0001')
  await pickDate(page, form.getByTestId('ship-cert-create-issue'), '2025-06-01')
  await pickDate(page, form.getByTestId('ship-cert-create-expiry'), '2030-05-31')
  // The survey arrangement comes from the preset (annual and intermediate, intermediate in year 2).
  await expect(form.getByRole('radio', { name: 'Annual and intermediate surveys' })).toHaveAttribute('aria-checked', 'true')
  await page.getByTestId('ship-cert-create-submit').click()

  const detail = page.getByTestId('ship-cert-detail')
  await expect(detail).toBeVisible()
  await expect(page.getByTestId('ship-cert-field-number')).toHaveValue('BWM-DEMO-0001')
  await expect(detail.getByTestId('survey-intermediate')).toBeVisible()
  await expect(detail.getByTestId('survey-window')).toHaveCount(4)

  // It is in the list, by its preset name (a fresh load, once the web database image is stored).
  await page.waitForTimeout(1000)
  await page.goto('/ship/certificates')
  await expect(page.getByTestId('ship-cert-row').filter({ hasText: 'Ballast Water Management' })).toHaveCount(1)
  expectClean(w)
})
