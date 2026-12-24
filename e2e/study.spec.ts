import { expect, test, type Page } from '@playwright/test'

import { sampleSaved } from './sampleSaved'

/**
 * Exam study against the production build with the demo record: the way in from Home, an answer that survives a
 * reload, a whole short session, the question bank and an own question. Every test also asserts no console errors and
 * no request leaving localhost.
 *
 *   npx playwright test e2e/study.spec.ts --trace off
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

const left = async (page: Page): Promise<number> => Number.parseInt((await page.getByTestId('study-left').textContent()) ?? '', 10)

test('Home opens exam study; an answer is explained, counted and kept', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/?seed=demo')
  const card = page.getByTestId('home-study')
  await expect(card).toContainText('questions left today')
  await card.getByRole('heading', { name: 'Exam study' }).click()
  await expect(page).toHaveURL(/\/study$/)
  await expect(page.getByTestId('study-chart')).toBeVisible()
  const before = await left(page)
  await sampleSaved(page)

  await page.getByTestId('study-start').click()
  await expect(page.getByTestId('study-check')).toBeDisabled()
  await page.getByRole('radio').first().click()
  // The second tap of a double tap lands on "Next question", which stands in the same place: it must not skip ahead.
  await page.getByTestId('study-check').dblclick()
  await expect(page.getByTestId('study-explanation')).toBeInViewport()
  await expect(page.getByTestId('study-returns')).toContainText(/Returns on|Comes again/)
  await expect(page.getByTestId('study-next')).toBeInViewport()
  await page.waitForTimeout(800) // the web demo writes its database 300 ms after a change
  await page.goto('/study')
  await expect(page.getByTestId('study-left')).toBeVisible()
  expect(await left(page)).toBe(before - 1)
  await expect(page.getByTestId('study-start')).toHaveText('Continue')
  expectClean(w)
})

test('an own question: written, asked as a card, taken back after delete', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/study/questions?seed=demo&show=own')
  await page.getByTestId('study-add').click()
  await page.getByTestId('study-form-save').click()
  await expect(page.getByText('Write the question')).toBeVisible()
  await expect(page.getByTestId('study-form-prompt')).toBeFocused()
  await page.getByTestId('study-form-prompt').fill('Which side is the pilot ladder on?')
  await page.getByTestId('study-form-answer').fill('The lee side')
  await page.getByTestId('study-form-save').click()
  const detail = page.getByTestId('study-detail')
  await expect(detail).toContainText('Which side is the pilot ladder on?')
  await expect(detail).toContainText('Not asked yet')
  await page.getByTestId('study-delete').click()
  await expect(page.getByTestId('study-count')).toHaveText('2 questions')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByTestId('study-count')).toHaveText('3 questions')

  await page.getByTestId('study-practise-these').click()
  // Three own questions: two are cards, one has choices. Finish them all.
  const show = page.getByTestId('study-show')
  const tankTop = page.getByRole('radio', { name: '20 t/m²' })
  for (let done = 0; done < 3; done++) {
    await expect(page.getByTestId('study-session')).toContainText(`${done} of 3 done`)
    await expect(show.or(tankTop)).toBeVisible()
    if (await show.isVisible()) {
      await show.click()
      await page.getByTestId('study-knew').click()
    } else {
      await tankTop.click()
      await page.getByTestId('study-check').click()
      await page.getByTestId('study-next').click()
    }
  }
  await expect(page.getByTestId('study-finished')).toContainText('3 of 3 right at the first try')
  await page.getByTestId('study-leave').click()
  await expect(page.getByTestId('study-hero')).toBeVisible()
  expectClean(w)
})

test('the bank: a subject, a search, a drawing, and a question taken out', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/study?seed=demo')
  await page.getByTestId('study-subject-colregs').click()
  await expect(page.getByTestId('study-count')).toHaveText('57 questions')
  await page.getByRole('searchbox').fill('trawling')
  await expect(page.getByTestId('study-count')).not.toHaveText('57 questions')
  await page.getByTestId('study-question-row').filter({ hasText: 'all-round lights' }).first().click()
  const detail = page.getByTestId('study-detail')
  await expect(detail.getByRole('img')).toBeVisible()
  await expect(detail.getByText('Right answer')).toHaveCount(1)
  await page.getByTestId('study-hide').click()
  await expect(page.getByTestId('study-detail-state')).toHaveText('Taken out')
  await page.getByTestId('study-hide').click()
  await expect(page.getByTestId('study-detail-state')).not.toHaveText('Taken out')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, 'no sideways scrolling').toBeLessThanOrEqual(0)
  expectClean(w)
})
