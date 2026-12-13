import { readFileSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

import { extractPdfText } from '../src/test/pdfText'

/**
 * Exports (Phase 2) against the production build: seed the demo, make each export, catch the
 * download and check the file in Node. Every test also asserts no console errors and no request
 * leaving localhost (the PDF code and fonts come from the app's own lazy chunks).
 *
 *   npx playwright test e2e/exports.spec.ts --trace off --project=phone-portrait --project=tablet-landscape
 */

const DEMO_BANK_ACCOUNT_NUMBER = '000123456789'
const CSV_HEADER = 'Category,Type,Title,Number,Issuing authority,Place of issue,Date of issue,Expiry date,Status,Original kept,Notes'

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

/** Create → options → Create in the dialog; returns the downloaded file's name and bytes. */
async function createExport(page: Page, kind: 'cv' | 'registerPdf' | 'registerCsv', configure?: () => Promise<void>): Promise<{ name: string; bytes: Buffer }> {
  await page.getByTestId(`export-create-${kind}`).click()
  await expect(page.getByTestId(`export-options-${kind}`)).toBeVisible()
  await configure?.()
  const downloading = page.waitForEvent('download')
  await page.getByTestId('export-options-create').click()
  const download = await downloading
  const path = await download.path()
  await expect(page.getByTestId(`export-result-${kind}`)).toBeVisible()
  await expect(page.getByTestId(`export-file-name-${kind}`)).toHaveText(download.suggestedFilename())
  return { name: download.suggestedFilename(), bytes: readFileSync(path) }
}

test('creates the CV, the register PDF and the register CSV as downloads', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/me/exports?seed=demo')
  await expect(page.getByTestId('export-card-cv')).toBeVisible()

  // CV with every option on: still one page, and never the bank account.
  const cv = await createExport(page, 'cv', async () => {
    await page.getByRole('switch', { name: /Include my photo/ }).click()
    await page.getByRole('switch', { name: /Include next of kin/ }).click()
  })
  expect(cv.name).toMatch(/^CV_\d{4}-\d{2}-\d{2}\.pdf$/)
  expect(cv.bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-')
  const cvPages = await extractPdfText(new Uint8Array(cv.bytes))
  expect(cvPages).toHaveLength(1)
  expect(cvPages[0]).toContain('Sample Officer')
  expect(cvPages[0]).toContain('Sample Relative')
  expect(cvPages.join('\n')).not.toContain(DEMO_BANK_ACCOUNT_NUMBER)
  await expect(page.getByTestId('export-result-cv')).toContainText('1 page')

  const pdf = await createExport(page, 'registerPdf')
  expect(pdf.name).toMatch(/^Certificate-register_\d{4}-\d{2}-\d{2}\.pdf$/)
  expect(pdf.bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-')
  const registerText = (await extractPdfText(new Uint8Array(pdf.bytes))).join('\n')
  expect(registerText).toContain('Certificate register')
  expect(registerText).toContain('P0000000A')
  expect(registerText).not.toContain(DEMO_BANK_ACCOUNT_NUMBER)

  const csv = await createExport(page, 'registerCsv')
  expect(csv.name).toMatch(/^Certificate-register_\d{4}-\d{2}-\d{2}\.csv$/)
  const text = csv.bytes.toString('utf8')
  expect(text.charCodeAt(0)).toBe(0xfeff)
  expect(text.slice(1).split('\r\n')[0]).toBe(CSV_HEADER)
  expect(text).toContain('P0000000A')
  expect(text).not.toContain(DEMO_BANK_ACCOUNT_NUMBER)

  expectClean(w)
})

test('masked register CSV shows only the last 4 characters of numbers', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/me/exports?seed=demo&options=registerCsv')
  await expect(page.getByTestId('export-options-registerCsv')).toBeVisible()
  await page.getByRole('switch', { name: /Hide document numbers/ }).click()
  const downloading = page.waitForEvent('download')
  await page.getByTestId('export-options-create').click()
  const text = readFileSync(await (await downloading).path()).toString('utf8')
  expect(text).not.toContain('P0000000A')
  expect(text).toContain('•••• 000A')
  expectClean(w)
})
