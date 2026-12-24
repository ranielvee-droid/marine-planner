import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

import { extractPdfText } from '../src/test/pdfText'
import { sampleSaved } from './sampleSaved'

/**
 * Rest hours against the production build with the demo record: the way in from Home and the Planner, marking a day
 * by dragging, the breach named on its day, clear and undo, and the month as PDF and CSV. Every test also asserts no
 * console errors and no request leaving localhost.
 *
 *   npx playwright test e2e/rest.spec.ts --trace off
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

const day = (back: number): string => new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10)

test('Home gives the time to stop work and opens the record; the Planner has it too', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/?seed=demo')
  const card = page.getByTestId('home-rest')
  await expect(card).toContainText('Latest time to stop work')
  await expect(card).toContainText(/\d\d:\d\d/)
  await card.getByRole('heading', { name: 'Rest hours' }).click()
  await expect(page.getByTestId('rest-month')).toBeVisible()
  await expect(page.getByTestId('rest-stop-by')).toBeVisible()
  await page.goto('/planner')
  await page.getByTestId('planner-rest').click()
  await expect(page).toHaveURL(/\/planner\/rest$/)
  expectClean(w)
})

test('mark a day by dragging, see it survive a reload, clear it and take that back', async ({ page }) => {
  const w = await watch(page)
  await page.goto(`/planner/rest/${day(15)}?seed=demo`)
  const grid = page.getByTestId('rest-grid')
  await expect(grid).toHaveAttribute('data-recorded', 'false')
  const from = grid.locator('[data-cell="16"]')
  await from.scrollIntoViewIfNeeded()
  const a = (await from.boundingBox())!
  const b = (await grid.locator('[data-cell="23"]').boundingBox())!
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 })
  await page.mouse.up()
  await expect(page.getByTestId('rest-day-summary')).toHaveText(/Work 4.h, rest 20.h/)
  await expect(page.getByTestId('rest-rules')).toBeVisible()
  // The web build writes its database to IndexedDB 300 ms after a change (Android writes SQLite at once).
  await page.waitForTimeout(900)
  await page.reload()
  await expect(page.getByTestId('rest-day-summary')).toHaveText(/Work 4.h, rest 20.h/)

  await page.getByTestId('rest-clear').click()
  await page.getByTestId('rest-clear-confirm').click()
  await expect(grid).toHaveAttribute('data-recorded', 'false')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByTestId('rest-day-summary')).toHaveText(/Work 4.h, rest 20.h/)
  expectClean(w)
})

test('a breach is named on its day, and the month exports as PDF and CSV', async ({ page }) => {
  const w = await watch(page)
  await page.goto(`/planner/rest/${day(9)}?seed=demo`)
  await expect(page.getByTestId('rest-rule-day')).toHaveAttribute('data-state', 'breach')
  await sampleSaved(page)
  await page.goto(`/planner/rest?month=${day(9).slice(0, 7)}`)
  await page.getByTestId('rest-export').click()
  const pdfDownload = page.waitForEvent('download')
  await page.getByTestId('rest-export-pdf').click()
  const pdf = await pdfDownload
  expect(pdf.suggestedFilename()).toBe(`Rest-hours_${day(9).slice(0, 7)}.pdf`)
  const text = (await extractPdfText(new Uint8Array(readFileSync(await pdf.path())))).join('\n')
  for (const part of ['Record of hours of rest', 'MV Example Carrier', 'Below the limit']) expect(text).toContain(part)
  const csvDownload = page.waitForEvent('download')
  await page.getByTestId('rest-export-csv').click()
  const csv = readFileSync(await (await csvDownload).path()).toString('utf8')
  expect(csv.split('\r\n').find((l) => l.startsWith(day(9)))).toContain('Below the limit')
  expectClean(w)
})
