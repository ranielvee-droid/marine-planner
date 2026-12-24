import { expect, test, type Page } from '@playwright/test'

/**
 * The duty calendar (Planner tab) against the production build: seed the demo, switch views, add a job
 * order with a due time, start it, mark it done, find it in Home's Today's duties, and find the demo's
 * overdue job order in Home's Overdue tile. Every test also asserts no console errors and no request
 * leaving localhost.
 *
 *   npx playwright test e2e/planner.spec.ts --trace off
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

async function chooseView(page: Page, name: 'Day' | 'Week' | 'Month'): Promise<void> {
  await page.getByTestId('planner-view').getByRole('radio', { name }).click()
}

const TITLE = 'Check the gangway safety net'

test('switch views, add a job order with a due time, start it, mark it done, and see it on Home', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/planner?seed=demo')
  await expect(page.getByTestId('planner-agenda')).toBeVisible()

  // Views: Week lists seven days, Month shows the month grid, Day the selected day with its watches.
  await chooseView(page, 'Week')
  await expect(page.getByTestId('planner-agenda')).toHaveAttribute('data-view', 'week')
  await expect(page.getByTestId('planner-day-section')).toHaveCount(7)
  await chooseView(page, 'Month')
  await expect(page.getByTestId('planner-calendar')).toHaveAttribute('data-shape', 'month')
  await chooseView(page, 'Day')
  await expect(page.getByTestId('planner-agenda')).toHaveAttribute('data-view', 'day')
  await expect(page.getByTestId('planner-watch-row')).toHaveCount(2)
  // Today is marked on the calendar.
  await expect(page.locator('[data-testid="planner-day"][aria-current="date"]')).toHaveCount(1)
  // Overdue work is pinned on top of the agenda.
  await expect(page.getByTestId('planner-group-overdue')).toContainText('Check the pilot ladder and its securing points')

  // Add a job order due today at a set time.
  await page.getByTestId('planner-add').click()
  const form = page.getByTestId('planner-new')
  await expect(form).toBeVisible()
  await form.getByLabel(/^Title/).fill(TITLE)
  await form.getByTestId('planner-given-by-pills').getByRole('button', { name: 'Chief Mate' }).click()
  await form.getByLabel('Due time').fill('2359')
  await form.getByLabel('Due time').blur()
  await expect(form.getByLabel('Due time')).toHaveValue('23:59')
  await page.getByTestId('planner-new-submit').click()

  // The new job opens; one tap starts it, one tap marks it done.
  const detail = page.getByTestId('planner-job-detail')
  await expect(detail).toBeVisible()
  await expect(detail).toHaveAttribute('data-status', 'to_do')
  await expect(detail.getByTestId('planner-job-due-line')).toContainText('23:59')
  await detail.getByTestId('planner-start').click()
  await expect(detail).toHaveAttribute('data-status', 'in_progress')
  await expect(detail.getByTestId('planner-job-status')).toContainText('In progress')
  await detail.getByTestId('planner-mark-done').click()
  await expect(detail).toHaveAttribute('data-status', 'done')
  await expect(detail.getByTestId('planner-reopen')).toBeVisible()

  // Home: today's duties list it (done, struck through), and the demo's overdue job order is under Needs action.
  // A phone shows the bottom bar on the five main screens only, so it goes back to the calendar first.
  if ((page.viewportSize()?.width ?? 0) < 600) await page.getByTestId('top-bar').getByRole('button', { name: 'Back' }).click()
  await page.getByRole('link', { name: 'Home' }).first().click()
  const today = page.getByTestId('home-jobs-list')
  await expect(today).toBeVisible()
  const row = today.getByTestId('home-job').filter({ hasText: TITLE })
  await expect(row).toHaveCount(1)
  await expect(row).toHaveAttribute('data-health', 'done')
  const overdue = page.getByTestId('home-attention').getByTestId('home-overdue-item').filter({ hasText: 'Check the pilot ladder and its securing points' })
  await expect(overdue).toHaveAttribute('data-source', 'jobOrder')
  await expect(overdue).toContainText(/Overdue \d+ (min|h|d)/)

  // The overdue row opens its job in the Planner.
  await overdue.getByRole('link').click()
  await expect(page).toHaveURL(/\/planner\/jobs\//)
  await expect(page.getByTestId('planner-job-detail')).toHaveAttribute('data-status', 'to_do')
  expectClean(w)
})

test('a new user sees the empty state with its one call to action', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/planner?seed=fresh')
  const empty = page.getByTestId('planner-empty')
  await expect(empty).toBeVisible()
  await expect(empty.getByRole('button', { name: 'Add your first job order' })).toBeVisible()
  await expect(page.getByTestId('planner-add')).toHaveCount(0)
  await empty.getByRole('button', { name: 'Add your first job order' }).click()
  await expect(page.getByTestId('planner-new')).toBeVisible()
  expectClean(w)
})
