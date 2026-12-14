import { expect, test, type Page } from '@playwright/test'

/**
 * Ship register (Phase 3) against the production build: seed the demo, filter the LSA/FFA register to
 * overdue, mark a service done and see its next due date move, add an item from a preset, close a
 * defect and export the "expiring" report. Every test also asserts no console errors and no request
 * leaving localhost.
 *
 *   npx playwright test e2e/ship-equipment.spec.ts --trace off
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

test('filter to overdue, mark a service done and see the next due date move', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/ship/equipment?seed=demo')
  await expect(page.getByTestId('equipment-groups')).toBeVisible()
  await expect(page.getByTestId('equipment-groups').locator('section').first()).toHaveAttribute('data-testid', 'equipment-group-attention')

  await page.getByTestId('equipment-status-filter').getByRole('button', { name: /Overdue/ }).click()
  await expect(page).toHaveURL(/status=overdue/)
  const rows = page.getByTestId('equipment-row')
  await expect(rows).toHaveCount(2)
  for (const status of await rows.evaluateAll((nodes) => nodes.map((n) => n.getAttribute('data-status')))) expect(['overdue', 'expired']).toContain(status)

  // The overdue liferaft: its service row, then Mark done (one tap, dated today).
  await rows.filter({ hasText: 'Liferaft' }).getByRole('button').first().click()
  const service = page.locator('[data-testid="due-row"][data-kind="service"]').first()
  await expect(service).toHaveAttribute('data-status', 'overdue')
  const before = await service.getAttribute('data-next')
  await service.getByTestId('due-mark-done').click()
  await expect(service).toHaveAttribute('data-status', 'ok')
  const after = await service.getAttribute('data-next')
  expect(after && before && after > before).toBe(true)
  await expect(page.getByTestId('history-row').first()).toBeVisible()
  expectClean(w)
})

test('add an item from a preset with its dates filled in', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/ship/equipment/new?seed=demo')
  await page.getByTestId('type-sart').getByRole('button').click()
  await expect(page.getByTestId('create-due-battery_expiry')).toBeVisible()
  await expect(page.getByTestId('ship-verify-note')).toBeVisible()
  await page.getByTestId('create-location').fill('Bridge wing, port')
  await page.getByTestId('create-serial').fill('SART-DEMO-2')
  await page.getByTestId('create-submit').click()
  await expect(page).toHaveURL(/\/ship\/equipment\/[^/?]+/)
  await expect(page.getByTestId('equipment-detail')).toBeVisible()
  await expect(page.getByTestId('equipment-field-serial')).toHaveValue('SART-DEMO-2')
  await expect(page.locator('[data-testid="due-row"][data-kind="battery_expiry"]')).toBeVisible()
  expectClean(w)
})

test('close a defect with a date and a note', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/ship/defects?seed=demo')
  const open = page.getByTestId('defect-group-open').getByTestId('defect-row')
  await expect(open).toHaveCount(1)
  await open.getByRole('button').click()
  await expect(page.getByTestId('defect-link-record')).toBeVisible()
  await page.getByTestId('defect-close').click()
  await page.getByTestId('defect-closing-note').fill('Painter renewed and made fast.')
  await page.getByTestId('defect-close-save').click()
  await expect(page.getByTestId('defect-closed')).toContainText('Painter renewed and made fast.')
  await expect(page.getByTestId('defect-group-open').getByTestId('defect-row')).toHaveCount(0)
  expectClean(w)
})

test('export the expiring report as PDF and CSV', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/ship/reports?seed=demo')
  await expect(page.getByTestId('report-expiring-summary')).toBeVisible()
  await page.getByTestId('report-days').getByRole('radio', { name: '90 days' }).click()
  await expect(page.getByTestId('report-expiring-rows').getByTestId('report-row').first()).toBeVisible()

  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByTestId('report-expiring-pdf').click()])
  expect(pdf.suggestedFilename()).toMatch(/^Ship-expiring-90-days_\d{4}-\d{2}-\d{2}\.pdf$/)
  await expect(page.getByTestId('report-expiring-result')).toBeVisible()

  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByTestId('report-expiring-csv').click()])
  expect(csv.suggestedFilename()).toMatch(/\.csv$/)
  expectClean(w)
})
