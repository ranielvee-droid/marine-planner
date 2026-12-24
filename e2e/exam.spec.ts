import { expect, test, type Page } from '@playwright/test'

import { sampleSaved } from './sampleSaved'

/**
 * The mock exam against the production build with the demo record: a paper that is left, reloaded and handed in, and
 * one that the clock hands in. Every test also asserts no console errors and no request leaving localhost.
 *
 *   npx playwright test e2e/exam.spec.ts --trace off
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

const choices = (page: Page) => page.getByTestId('study-choices').getByRole('radio')
/** Opens a question from the overview. Tablets show it beside the question, phones in a sheet that closes again. */
async function goTo(page: Page, name: string): Promise<void> {
  const map = page.getByTestId('exam-map')
  await expect(page.getByTestId('exam-run')).toBeVisible()
  const sheet = await page.getByTestId('exam-overview').isVisible()
  if (sheet) await page.getByTestId('exam-overview').click()
  await map.getByRole('button', { name }).click()
  if (sheet) await expect(map).toHaveCount(0)
}

test('an exam can be left, reloaded, continued and handed in', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/study?seed=demo')
  await expect(page.getByTestId('study-exam')).toContainText('Mock exam')
  await sampleSaved(page)
  await page.getByTestId('study-exam').click()
  await expect(page.getByTestId('exam-chart')).toBeAttached()
  await expect(page.getByTestId('exam-row')).toHaveCount(4)
  await page.getByRole('radio', { name: /Short exam/ }).click()
  await page.getByTestId('exam-start').click()

  await expect(page.getByTestId('exam-timer')).toContainText(/4[45]:\d\d/)
  await choices(page).nth(1).click()
  await expect(choices(page).nth(1)).toBeChecked()
  await expect(page.getByTestId('study-result')).toHaveCount(0)
  await page.getByTestId('exam-next').click()
  await choices(page).nth(2).click()
  await page.getByTestId('exam-mark').click()
  await expect(page.getByTestId('exam-next')).toBeInViewport()
  await page.waitForTimeout(800) // the web demo writes its database 300 ms after a change

  await page.goto('/study')
  await expect(page.getByTestId('study-exam')).toContainText('2 of 30 answered')
  await page.getByTestId('study-exam').click()
  // It opens at the first question without an answer.
  await expect(page.getByTestId('exam-run')).toContainText('3 of 30')
  await goTo(page, 'Question 2, Answered, Marked')
  await expect(choices(page).nth(2)).toBeChecked()
  await goTo(page, 'Question 30, Not answered')
  await page.getByTestId('exam-finish').click()
  await expect(page.getByRole('alertdialog')).toContainText('28 questions are not answered')
  await page.getByTestId('exam-hand-in-confirm').click()

  await expect(page.getByTestId('exam-result-hero')).toContainText(/[012] of 30 right/)
  await expect(page.getByTestId('exam-parts')).toContainText('GMDSS')
  await page.getByTestId('exam-review-filter').getByRole('radio', { name: /All/ }).click()
  await expect(page.getByTestId('exam-review-line')).toHaveCount(30)
  await page.getByTestId('exam-practise').click()
  await expect(page.getByTestId('study-session')).toContainText('0 of 20 done')
  expectClean(w)
})

test('the clock hands the exam in, also when nobody is looking', async ({ page }) => {
  const w = await watch(page)
  await page.clock.install({ time: new Date('2026-12-24T08:00:00Z') })
  await page.goto('/study/exam?seed=demo')
  await page.getByRole('radio', { name: /One subject/ }).click()
  await page.getByTestId('exam-start').click()
  await expect(page.getByTestId('exam-timer')).toContainText('30:00')
  await choices(page).first().click()
  await page.clock.fastForward('26:00')
  await expect(page.getByTestId('exam-timer')).toHaveAttribute('data-last', 'true')
  await page.clock.fastForward('10:00')
  await expect(page.getByTestId('exam-result-hero')).toContainText('The time ran out')
  await expect(page.getByTestId('exam-result-hero')).toContainText(/30\s?min/)
  await expect(page.getByTestId('exam-result-hero')).toContainText('19')
  expectClean(w)
})

test('a drawing never squeezes the choices', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/study/exam?seed=demo')
  await page.getByRole('radio', { name: /One subject/ }).click()
  await page.getByRole('button', { name: /Subject/ }).click()
  await page.getByRole('radio', { name: 'COLREGs' }).click()
  await page.getByTestId('exam-start').click()
  await expect(page.getByTestId('exam-run')).toBeVisible()
  // The numbers of the overview never touch each other.
  if (await page.getByTestId('exam-overview').isVisible()) await page.getByTestId('exam-overview').click()
  const numbers = page.getByTestId('exam-map').getByRole('button')
  await expect(numbers).toHaveCount(20)
  const [first, second] = [(await numbers.nth(0).boundingBox())!, (await numbers.nth(1).boundingBox())!]
  expect(first.width).toBeGreaterThanOrEqual(47.9)
  expect(second.x - first.x - first.width).toBeGreaterThanOrEqual(4)
  await numbers.first().click()
  let drawings = 0
  for (let i = 1; i <= 20; i++) {
    if (await page.getByTestId('study-figure').isVisible()) {
      drawings += 1
      expect((await page.getByTestId('study-choices').boundingBox())!.width, `question ${i}`).toBeGreaterThan(250)
    }
    if (i < 20) {
      await page.getByTestId('exam-next').click()
      await expect(page.getByTestId('exam-run')).toContainText(`${i + 1} of 20`)
    }
  }
  expect(drawings).toBeGreaterThan(0)
  expectClean(w)
})
