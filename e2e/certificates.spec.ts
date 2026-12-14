import { expect, test, type Locator, type Page } from '@playwright/test'

/**
 * Certificate register (Phase 2) against the production build: seed the demo, filter, open the
 * passport, set the workflow, renew it, read the renewal history, add a new document with scans.
 * Every test also asserts no console errors and no request leaving localhost.
 *
 *   npx playwright test e2e/certificates.spec.ts --trace off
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

/**
 * The open record's one large title (final review #2): on a single-pane phone the record name is the
 * app bar's h1 and the detail renders no heading of its own; beside the list it is the detail's heading.
 */
async function expectRecordTitle(page: Page, text: string): Promise<void> {
  const own = page.getByTestId('cert-detail-title')
  const bar = page.getByTestId('top-bar').locator('h1')
  await expect.poll(async () => ((await own.count()) > 0 ? own.innerText() : bar.innerText())).toBe(text)
  // Never two large titles with the record name.
  if ((await own.count()) > 0) await expect(bar).not.toHaveText(text)
}

function expectClean(w: Watch): void {
  expect(w.consoleErrors, 'console errors').toEqual([])
  expect(w.external, 'non-localhost requests').toEqual([])
}

/** An 8 × 6 PNG (fictional "scan") and a minimal PDF. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAEUlEQVR4nGM4cekOVsQwkBIAmjR2IXSlPcIAAAAASUVORK5CYII=', 'base64')
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n', 'latin1')

/** Opens a DateField inside `container` and types the date in the picker sheet. */
async function pickDate(page: Page, container: Locator, ymd: string): Promise<void> {
  await container.getByRole('button').first().click()
  const dialog = page.getByRole('dialog').last()
  await dialog.getByRole('textbox', { name: 'Or type a date' }).fill(ymd)
  await dialog.getByRole('button', { name: 'Set date' }).click()
  await expect(page.getByRole('textbox', { name: 'Or type a date' })).toHaveCount(0)
}

/**
 * Turns a status filter on or off: the pill in the list's status row, or, on short windows (phone
 * landscape) where only chosen pills stay on screen, the same pill inside the Filter sheet.
 */
async function toggleStatus(page: Page, name: RegExp): Promise<void> {
  const pill = page.getByTestId('cert-status-filter').getByRole('button', { name })
  if ((await pill.count()) > 0) {
    await pill.click()
    return
  }
  await page.getByTestId('cert-filter-open').click()
  await page.getByTestId('cert-sheet-status').getByRole('button', { name }).click()
  await page.getByTestId('cert-filter-done').click()
}

function row(page: Page, title: string): Locator {
  return page.getByTestId('cert-row').filter({ has: page.getByText(title, { exact: true }) })
}

test('filter, open the passport, set the workflow, renew it and read the history', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/me/certificates?seed=demo')
  await expect(page.getByTestId('cert-groups')).toBeVisible()

  // "Needs attention" comes first in Most urgent order.
  await expect(page.getByTestId('cert-groups').locator('section').first()).toHaveAttribute('data-testid', 'cert-group-attention')

  // At rest the phone FAB never covers a status placard in the first viewport (final review #6).
  // Only the phone layout has the floating button; elsewhere Add sits in the list header.
  const fabLocator = page.locator('[data-fab] [data-testid="cert-add"]')
  const fab = (await fabLocator.count()) > 0 ? await fabLocator.boundingBox() : null
  const viewport = page.viewportSize()
  const overlaps: string[] = []
  if (fab && viewport) {
    for (const chip of await page.getByTestId('cert-status').all()) {
      const r = await chip.boundingBox()
      if (!r || r.y + r.height <= 0 || r.y >= viewport.height) continue
      if (r.x < fab.x + fab.width && r.x + r.width > fab.x && r.y < fab.y + fab.height && r.y + r.height > fab.y) overlaps.push(`${Math.round(r.x)},${Math.round(r.y)}`)
    }
  }
  expect(overlaps, 'status placards under the FAB').toEqual([])

  // Filter: Expiring soon.
  await toggleStatus(page, /Expiring soon/)
  await expect(page).toHaveURL(/status=expiring_soon/)
  await expect(page.getByTestId('cert-row')).toHaveCount(2)
  await expect(row(page, 'Medical certificate (PEME)')).toBeVisible()
  await expect(row(page, 'Passport')).toHaveCount(0)
  await toggleStatus(page, /Expiring soon/)
  await expect(page.getByTestId('cert-row')).toHaveCount(14)

  // The page itself never scrolls: only the shell's content and the panels do.
  expect(await page.evaluate('document.documentElement.scrollHeight <= window.innerHeight')).toBe(true)

  // Open the passport.
  await row(page, 'Passport').click()
  await expectRecordTitle(page, 'Passport')
  await expect(page.getByTestId('cert-next-contract-issue')).toContainText('Under 6 months left')
  const oldUrl = page.url()

  // Workflow: In renewal (saved, and shown as a tag beside the status).
  await page.getByTestId('cert-workflow-pills').getByRole('radio', { name: /In renewal/ }).click()
  await expect(page.getByTestId('cert-detail').getByTestId('cert-workflow-tag')).toHaveText('In renewal')

  // Renew with new dates.
  await page.getByTestId('cert-renew').click()
  const sheet = page.getByTestId('renew-sheet')
  await expect(sheet.getByTestId('renew-number')).toHaveValue('P0000000A')
  await sheet.getByTestId('renew-number').fill('P0000001B')
  await pickDate(page, sheet.getByTestId('renew-issue'), '2026-12-01')
  await pickDate(page, sheet.getByTestId('renew-expiry'), '2036-11-30')
  await page.getByTestId('renew-submit').click()
  await expect(page).not.toHaveURL(oldUrl)
  await expect(page.getByTestId('cert-field-number')).toHaveValue('P0000001B')
  // The renewed record starts with no workflow flag.
  await expect(page.getByTestId('cert-detail').getByTestId('cert-workflow-tag')).toHaveCount(0)

  // Renewal history: the old passport, read-only.
  const history = page.getByTestId('cert-history-row')
  await expect(history).toHaveCount(1)
  await expect(history).toContainText('P0000000A')
  await history.click()
  await expect(page.getByTestId('cert-detail')).toHaveAttribute('data-readonly', 'true')
  await expect(page.getByText('Older version', { exact: true })).toBeVisible()
  await expect(page.getByTestId('cert-field-number')).toHaveCount(0)
  await page.getByTestId('cert-open-current').click()
  await expect(page.getByTestId('cert-field-number')).toHaveValue('P0000001B')
  expectClean(w)
})

test('adds a new document, then its front scan and a PDF', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/me/certificates?seed=demo')
  await expect(page.getByTestId('cert-groups')).toBeVisible()
  await page.getByTestId('cert-add').click()
  const form = page.getByTestId('cert-create')
  await expect(form).toBeVisible()

  // Validation first: nothing entered.
  await page.getByTestId('cert-create-submit').click()
  await expect(form.getByText('Enter the document number.')).toBeVisible()

  await page.getByTestId('cert-create-type').click()
  await page.getByTestId('type-sso').click()
  await page.getByTestId('cert-create-number').fill('SSO-0000000')
  await pickDate(page, page.getByTestId('cert-create-issue'), '2026-11-20')
  await pickDate(page, page.getByTestId('cert-create-expiry'), '2031-11-19')
  await page.getByTestId('cert-create-submit').click()
  await expectRecordTitle(page, 'Ship security officer (SSO)')
  await expect(page).toHaveURL(/\/me\/certificates\/[0-9a-f-]{36}/)

  // From 1200 dp the scans live in the preview panel (page tiles); below it, in the form's slots.
  const panel = page.getByTestId('cert-preview')
  const inPanel = (await panel.count()) > 0
  const scans = inPanel ? panel : page.getByTestId('cert-scans').first()

  // Front: "Choose an image" opens the file picker (web).
  if (inPanel) await panel.getByTestId('cert-preview-add-front').click()
  else await scans.getByRole('button', { name: /Add front scan/i }).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByTestId('scan-source-image').click()
  await (await chooser).setFiles({ name: 'front.png', mimeType: 'image/png', buffer: PNG })
  if (inPanel) await expect(panel.getByTestId('cert-preview-page-front')).toBeVisible()
  else await expect(scans.getByTestId('cert-scan-front')).toHaveAttribute('data-filled', 'true')

  // PDF.
  const pdfChooser = page.waitForEvent('filechooser')
  if (inPanel) await panel.getByTestId('cert-preview-add-pdf').click()
  else await scans.getByRole('button', { name: /Add PDF scan/i }).click()
  await (await pdfChooser).setFiles({ name: 'certificate.pdf', mimeType: 'application/pdf', buffer: PDF })
  if (inPanel) await expect(panel.getByTestId('cert-preview-page-pdf')).toBeVisible()
  else await expect(scans.getByTestId('cert-scan-pdf')).toHaveAttribute('data-filled', 'true')

  // Both survive a reload (stored rows and files). The web build persists its database image to
  // IndexedDB on a 300 ms debounce (Android writes SQLite at once): let that save run first.
  await page.waitForTimeout(1000)
  await page.reload()
  if (inPanel) {
    await expect(page.getByTestId('cert-preview').getByTestId('cert-preview-page-front')).toBeVisible()
    await expect(page.getByTestId('cert-preview').getByTestId('cert-preview-page-pdf')).toBeVisible()
  } else {
    await expect(page.getByTestId('cert-scans').first().getByTestId('cert-scan-front')).toHaveAttribute('data-filled', 'true')
    await expect(page.getByTestId('cert-scans').first().getByTestId('cert-scan-pdf')).toHaveAttribute('data-filled', 'true')
  }
  expectClean(w)
})
