import { expect, test, type Page } from '@playwright/test'

import { sampleSaved } from './sampleSaved'

/**
 * The COLREGs against the production build with the demo record: the way in, a meeting that plays to its end, the
 * lights by drag and by day, the radar, the signals, the rule cards, and quiz answers that survive a reload. Every
 * test also asserts no console errors, no request leaving localhost and no sideways overflow.
 *
 *   npx playwright test e2e/colregs.spec.ts --trace off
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

async function expectClean(page: Page, w: Watch): Promise<void> {
  expect(w.consoleErrors, 'console errors').toEqual([])
  expect(w.external, 'non-localhost requests').toEqual([])
  expect(await page.evaluate('document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll("main")].some((e) => e.scrollWidth > e.clientWidth + 1)'), 'sideways overflow').toBe(false)
}

test('Exam study leads to the COLREGs; a quiz answer is explained, counted and kept', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/study?seed=demo')
  await sampleSaved(page)
  await page.getByTestId('study-colregs').click()
  await expect(page).toHaveURL(/\/study\/colregs$/)
  await expect(page.getByTestId('colregs-known')).toContainText('pictures known')
  await expectClean(page, w)
  await page.getByTestId('colregs-topic-fog').click()
  await expect(page.getByTestId('quiz')).toHaveAttribute('data-item', /^fog:/)
  await expect(page.getByTestId('radar')).not.toHaveAttribute('data-sector', /./)
  await page.getByRole('radio').first().click()
  await page.getByTestId('quiz-check').click()
  await expect(page.getByTestId('quiz-reason')).toBeVisible()
  await expect(page.getByTestId('radar')).toHaveAttribute('data-sector', /./)
  const right = (await page.getByTestId('study-result').getAttribute('data-state')) === 'right'
  await expectClean(page, w)
  // The demo's database is written a moment after the answer.
  await page.waitForTimeout(800)
  await page.goto('/study/colregs')
  await expect(page.getByTestId('colregs-topic-fog')).toContainText(right ? /known/ : /[0-3] of 4 known/)
  await expectClean(page, w)
})

test('a meeting plays to its end, and nobody acting ends in a collision', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/study/colregs/encounter?meet=headOn&seed=demo')
  await expect(page.getByTestId('encounter-verdict')).toContainText('Both of you turn to starboard')
  await page.getByTestId('player-play').click()
  const scrub = page.getByTestId('player-scrub').locator('input').or(page.locator('input[data-testid="player-scrub"]'))
  await expect.poll(async () => Number(await scrub.first().inputValue()), { timeout: 8000 }).toBeGreaterThan(1)
  await page.getByTestId('player-start').click()
  await page.getByTestId('encounter-policy').getByRole('radio', { name: 'Nobody acts' }).click()
  await scrub.first().press('End')
  await expect(page.getByTestId('chart-collision')).toBeVisible()
  await expectClean(page, w)
})

test('the ship turns under the finger, and her shapes show by day', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/study/colregs/lights/power?seed=demo')
  const seen = page.getByTestId('lights-seen')
  await expect(seen).toBeVisible()
  const before = await seen.textContent()
  const box = (await page.getByTestId('lights-stage').boundingBox())!
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.85, box.y + box.height / 2, { steps: 8 })
  await page.mouse.up()
  await expect(seen).not.toHaveText(before!)
  await page.getByRole('radio', { name: 'Day', exact: true }).click()
  await expect(seen).toContainText('no shape by day')
  await expectClean(page, w)
})

test('radar, signals and rule cards open and answer', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/study/colregs/fog?seed=demo')
  await page.getByTestId('fog-places').getByRole('radio', { name: 'Port quarter' }).click()
  await expect(page.getByTestId('fog-verdict')).toContainText('Turn away, to starboard')
  await expectClean(page, w)
  await page.goto('/study/colregs/sounds?seed=demo')
  await page.getByTestId('signal-toStarboard').click()
  await expect(page.getByTestId('sounds-name')).toContainText('turning to starboard')
  await page.getByTestId('sounds-play').click()
  await expectClean(page, w)
  await page.goto('/study/colregs/rules/19?seed=demo')
  await expect(page.getByTestId('rule-card')).toContainText('Rule 19')
  await page.getByTestId('rule-tool').click()
  await expect(page).toHaveURL(/\/colregs\/fog$/)
  await expectClean(page, w)
})

test('a meeting is watched with its controls in view, on every screen size', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/study/colregs/encounter?seed=demo')
  await sampleSaved(page)
  for (const path of ['encounter', 'fog']) {
    await page.goto(`/study/colregs/${path}`)
    const play = page.getByTestId('player-play')
    await play.scrollIntoViewIfNeeded()
    // The picture (its card starts with it) down to the Play button, against the room under the header.
    const [height, room] = await play.evaluate((button) => {
      const card = button.closest('section')!
      const main = document.querySelector('main')!
      const header = document.querySelector('header')
      const sticky = header && main.contains(header) ? header.getBoundingClientRect().height : main.getBoundingClientRect().top
      return [button.getBoundingClientRect().bottom - card.getBoundingClientRect().top, innerHeight - sticky]
    })
    expect(height, `${path}: picture and Play together`).toBeLessThanOrEqual(room)
  }
  await expectClean(page, w)
})
