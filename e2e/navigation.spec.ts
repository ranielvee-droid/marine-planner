import { expect, test, type Page } from '@playwright/test'

import { formatBearing, gyroErrorByAmplitude, reduceSight } from '../src/lib/astro'
import { solveCpa } from '../src/lib/bridge/cpa'

/**
 * The Navigation tab against the production build: enter a Sun sight by hand and check the intercept and
 * Zn against the navigation core run here in Node; save it to the log; run the gyro error by amplitude in
 * both horizon conventions (the bearings must differ by the correction shown); open the almanac. Every
 * test also asserts no console errors and no request leaving localhost.
 *
 *   npx playwright test e2e/navigation.spec.ts --trace off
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

/** Types into a figure field and leaves it (the fields validate and tidy on blur). */
async function enter(page: Page, testId: string, text: string): Promise<void> {
  const field = page.getByTestId(testId)
  await field.fill(text)
  await field.blur()
}

test('enter a Sun sight by hand: the intercept and Zn are the core’s; save it to the log', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/navigation?seed=demo')
  await expect(page.getByTestId('nav-disclaimer')).toHaveText("Cross-check only. Doesn't replace official methods, publications or ECDIS.")
  await page.getByText('Sight reduction (LOP)').click()
  await expect(page).toHaveURL(/\/navigation\/sight$/)
  const result = page.getByTestId('nav-sight-result')
  await expect(result).toHaveAttribute('data-state', 'incomplete')

  // Body: the Sun, lower limb (the defaults). Time in UTC: 21 Jun 2026 08:30:00.
  await expect(page.getByTestId('nav-body')).toHaveAttribute('data-value', 'sun')
  await page.getByRole('button', { name: /^Date/ }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByLabel('Or type a date').fill('21/06/2026')
  await sheet.getByRole('button', { name: 'Set date' }).click()
  await enter(page, 'nav-clock', '083000')
  await expect(page.getByTestId('nav-clock')).toHaveValue('08:30:00')
  // DR 36° 20.0′ N 015° 30.0′ W, typed the way it is written, letters included.
  await enter(page, 'nav-lat', '36 20.0 N')
  await enter(page, 'nav-lon', "015°30.0'W")
  await expect(page.getByTestId('nav-lat')).toHaveValue('36° 20.0′')
  // Sextant: Hs 30° 26.6′, height of eye 15 m, index error 1.2′ on the arc.
  await enter(page, 'nav-hs', '30 26.6')
  await enter(page, 'nav-hoe', '15')
  await enter(page, 'nav-ie', '1.2 on')
  await expect(page.getByTestId('nav-utc-used')).toContainText('21 Jun 2026 08:30:00 UTC')
  await expect(result).toHaveAttribute('data-state', 'ready')

  // The same sight through the navigation core, here in Node.
  const r = reduceSight({
    body: 'sun',
    utc: new Date(Date.UTC(2026, 5, 21, 8, 30)),
    dr: { lat: 36 + 20 / 60, lon: -15.5 },
    sextant: { hs: 30 + 26.6 / 60, indexErrorMin: 1.2, heightOfEyeM: 15, limb: 'lower', temperatureC: 10, pressureHPa: 1010 },
  })
  await expect(result).toHaveAttribute('data-intercept', r.interceptNm.toFixed(3))
  await expect(result).toHaveAttribute('data-zn', r.zn.toFixed(3))
  await expect(result.getByTestId('nav-sight-result-readout')).toContainText(Math.abs(r.interceptNm).toFixed(1))
  await expect(result.getByTestId('nav-sight-result-readout')).toContainText(r.direction === 'toward' ? 'Toward' : 'Away')
  await expect(result.getByTestId('nav-sight-result-facts')).toContainText(formatBearing(r.zn))
  await expect(page.getByTestId('nav-lop-plot')).toBeVisible()

  // Save to the log; the entry is there with its result.
  await result.getByTestId('nav-sight-result-save').click()
  await expect(result.getByTestId('nav-sight-result-save')).toHaveText(/Saved/)
  // In-app (no reload): the toast's action opens the saved entry in the log.
  await page.getByRole('button', { name: 'Open log' }).click()
  await expect(page).toHaveURL(/\/navigation\/log\/.+/)
  await expect(page.getByTestId('nav-log-detail')).toHaveAttribute('data-kind', 'sight')
  await expect(page.getByTestId('nav-log-facts')).toContainText(formatBearing(r.zn))
  // The log reads it back from the database: the entry carries the intercept.
  await expect(page.getByTestId('nav-log-facts')).toContainText(`${Math.abs(r.interceptNm).toFixed(1)}`)
  expectClean(w)
})

test('gyro error by amplitude in both conventions: the bearings differ by the correction', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/navigation/amplitude?seed=demo&demo=1')
  const result = page.getByTestId('nav-amplitude-result')
  await expect(result).toHaveAttribute('data-state', 'ready')
  // Default: lower limb half a diameter above the visible horizon (owner decision 1).
  await expect(result).toHaveAttribute('data-convention', 'lowerLimbHalfDiameter')
  const visible = Number(await result.getAttribute('data-true-bearing'))
  const correction = Number(await result.getAttribute('data-correction'))
  await expect(result.getByTestId('nav-amplitude-result-facts')).toContainText('Visible-horizon correction')

  await page.getByRole('radio', { name: "Sun's centre on the celestial horizon" }).click()
  await expect(result).toHaveAttribute('data-convention', 'celestial')
  const celestial = Number(await result.getAttribute('data-true-bearing'))
  expect(correction).not.toBe(0)
  expect(Math.abs(visible - celestial - correction)).toBeLessThan(0.001)

  // And both match the core.
  const utc = new Date(Date.UTC(2026, 7, 10, 22, 28, 40))
  const core = gyroErrorByAmplitude({ body: 'sun', utc, lat: 20, lon: -60, event: 'setting', convention: 'celestial', gyroBearing: 287.2 })
  expect(Math.abs(core.trueBearing - celestial)).toBeLessThan(0.0001)
  await expect(result.getByTestId('nav-amplitude-result-readout')).toContainText({ LOW: 'Low', HIGH: 'High', NIL: 'Nil' }[core.gyro.name])
  expectClean(w)
})

test('open the almanac: GHA and Dec of the bodies, SHA and Dec of the stars', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/navigation?seed=demo')
  await page.getByText('Almanac', { exact: true }).click()
  await expect(page).toHaveURL(/\/navigation\/almanac$/)
  await expect(page.getByTestId('nav-almanac-bodies').locator('tr[data-body="sun"]')).toBeVisible()
  await expect(page.getByTestId('nav-almanac-stars').locator('tbody tr')).toHaveCount(58)
  await page.getByTestId('nav-almanac-check-dates').getByRole('button').first().click()
  await expect(page.getByTestId('nav-utc-used')).toContainText('15 Jan 2026 00:00:00 UTC')
  await expect(page.getByTestId('nav-almanac-check')).toContainText('0.2′')
  // The check against the printed almanac is in the app: five dates, empty printed columns, a printable sheet.
  await expect(page.getByTestId('nav-almanac-check-date')).toHaveCount(5)
  await expect(page.getByTestId('nav-almanac-check-print')).toBeVisible()
  await expect(page.getByTestId('nav-almanac')).not.toContainText('docs/navigation')
  expectClean(w)
})

test('CPA typed by hand: the figure is the core’s, no limit is made up, and the trial and the plot follow', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/navigation?seed=demo')
  await page.getByText('CPA from two plots').click()
  await expect(page).toHaveURL(/\/navigation\/cpa$/)
  const result = page.getByTestId('nav-cpa-result')
  await expect(result).toHaveAttribute('data-state', 'incomplete')
  await expect(page.getByTestId('nav-min-cpa')).toHaveValue('')
  await enter(page, 'nav-course', '045')
  await enter(page, 'nav-speed', '14')
  await enter(page, 'nav-range1', '10')
  await enter(page, 'nav-bearing1', '090')
  await enter(page, 'nav-range2', '8')
  await enter(page, 'nav-bearing2', '088')
  await enter(page, 'nav-interval', '6')
  await expect(result).toHaveAttribute('data-state', 'ready')
  const core = solveCpa({ own: { course: 45, speed: 14 }, first: { range: 10, bearing: 90 }, second: { range: 8, bearing: 88 }, interval: 6 })
  expect(Math.abs(Number(await result.getAttribute('data-cpa')) - core.now.range)).toBeLessThan(0.001)
  await expect(result).not.toContainText('your limit')
  // The contact moves when the plot is played.
  const plot = page.getByTestId('nav-cpa-picture')
  await plot.scrollIntoViewIfNeeded()
  const before = await plot.locator('svg').first().innerHTML()
  await plot.getByRole('button', { name: 'Play' }).click()
  await expect.poll(async () => (await plot.locator('svg').first().innerHTML()) !== before).toBe(true)
  await plot.getByRole('radio', { name: 'True' }).click()
  await expect(plot.getByRole('radio', { name: 'True' })).toBeChecked()
  expectClean(w)
})

test('every new tool opens on its worked example, shows its working, and stays inside the screen', async ({ page }) => {
  const w = await watch(page)
  for (const [path, id] of [['sun-moon', 'sun-moon'], ['noon', 'noon'], ['polaris', 'polaris'], ['stars', 'stars'], ['cpa', 'cpa'], ['squat', 'squat'], ['tide', 'tide'], ['great-circle', 'passage']] as const) {
    await page.goto(`/navigation/${path}?seed=demo&demo=1`)
    await expect(page.getByTestId(`nav-${id}-result`)).toHaveAttribute('data-state', 'ready')
    await expect(page.getByTestId('nav-disclaimer')).toBeVisible()
    // Wide tablets show the working open beside the result; elsewhere it opens on request.
    const show = page.getByRole('button', { name: 'Show working' })
    if (await show.isVisible()) await show.click()
    await expect(page.locator('[data-testid$="-working"]:visible').first()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(0)
  }
  expectClean(w)
})
