import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import type { ComponentType } from 'react'
import { Body, Observer, SearchRiseSet } from 'astronomy-engine'
import { afterEach, describe, expect, it } from 'vitest'

import { listNavLog } from '@/data/repositories/navLog'
import { renderWithProviders } from '@/test/utils'

import CpaTool from '../tools/CpaTool'
import NoonScreen from '../tools/NoonTool'
import PassageScreen from '../tools/PassageTool'
import PolarisScreen from '../tools/PolarisTool'
import SquatTool from '../tools/SquatTool'
import StarScreen from '../tools/StarTool'
import SunMoonScreen from '../tools/SunMoonTool'
import TideTool from '../tools/TideTool'

const open = (Tool: ComponentType, path: string) => renderWithProviders(<Tool />, { route: `/navigation/${path}` })
const panel = (id: string) => screen.findByTestId(`nav-${id}-result`, undefined, { timeout: 5000 })
afterEach(cleanup)
const ready = async (id: string) => {
  const el = await panel(id)
  await waitFor(() => expect(el).toHaveAttribute('data-state', 'ready'))
  return el
}

describe('the planning tools, from the typed example to the figure on screen', () => {
  it('Sun and Moon: Manila Bay, zone time', async () => {
    await open(SunMoonScreen, 'sun-moon?demo=1')
    const el = await ready('sun-moon')
    // The same day from astronomy-engine's own search, on the clock eight hours ahead.
    const from = new Date('2026-09-07T16:00:00Z')
    for (const way of [1, -1]) {
      const utc = SearchRiseSet(Body.Sun, new Observer(14.5, 120.5, 0), way, from, 1)!.date.getTime()
      expect(screen.getByTestId('nav-sun-moon-hero')).toHaveTextContent(new Date(Math.round(utc / 60_000) * 60_000 + 8 * 3_600_000).toISOString().slice(11, 16))
    }
    expect(el).toHaveTextContent('Moonrise')
    expect(screen.getByTestId('moon-disc')).toBeInTheDocument()
  })
  it('noon sight: latitude, and it is saved to the log', async () => {
    const { db } = await open(NoonScreen, 'noon?demo=1')
    const el = await ready('noon')
    expect(Math.abs(Number(el.getAttribute('data-lat')) - 40)).toBeLessThan(0.5)
    fireEvent.click(screen.getByTestId('nav-noon-result-save'))
    await waitFor(async () => expect((await listNavLog(db))[0]?.kind).toBe('noon'))
  })
  it('Polaris: latitude and gyro error', async () => {
    const { db } = await open(PolarisScreen, 'polaris?demo=1')
    const el = await ready('polaris')
    expect(Math.abs(Number(el.getAttribute('data-lat')) - 25)).toBeLessThan(0.5)
    expect(el).toHaveTextContent('Gyro error')
    fireEvent.click(screen.getByTestId('nav-polaris-result-save'))
    await waitFor(async () => expect((await listNavLog(db))[0]?.results.gyroErrorDeg).toBeTypeOf('number'))
  })
  it('stars: three for a fix, and the evening time is worked out', async () => {
    await open(StarScreen, 'stars?demo=1')
    const el = await ready('stars')
    expect(el.getAttribute('data-best')!.split(',')).toHaveLength(3)
    fireEvent.click(screen.getByTestId('nav-stars-dawn'))
    await waitFor(() => expect(screen.getByTestId('nav-clock')).not.toHaveValue('20:20:00'))
  })
  it('stars: says so when the Sun is up, above the chart', async () => {
    await open(StarScreen, 'stars?demo=1')
    const el = await ready('stars')
    const clock = screen.getByTestId('nav-clock')
    fireEvent.change(clock, { target: { value: '14:00:00' } })
    fireEvent.blur(clock)
    await waitFor(() => expect(el).toHaveTextContent('The Sun is up'))
    expect(screen.getByText(/The Sun is up/).compareDocumentPosition(screen.getByTestId('sky-chart')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
  it('CPA: under the limit before, over it after the trial', async () => {
    await open(CpaTool, 'cpa?demo=1')
    const el = await ready('cpa')
    expect(Number(el.getAttribute('data-cpa'))).toBeLessThan(1)
    expect(Number(el.getAttribute('data-trial-cpa'))).toBeGreaterThan(1)
    expect(el).toHaveTextContent('Under your limit')
    expect(el).toHaveTextContent('Over your limit')
  })
  it('CPA: names what is missing, and makes up no limit', async () => {
    await open(CpaTool, 'cpa')
    const el = await panel('cpa')
    expect(el).toHaveAttribute('data-state', 'incomplete')
    expect(el).toHaveTextContent('the first range')
    expect(screen.getByTestId('nav-min-cpa')).toHaveValue('')
  })
  it('squat: 14.0 + 1.5 − 11.5 − 0.82 × 144 ÷ 100 − 0.3', async () => {
    await open(SquatTool, 'squat?demo=1')
    const el = await ready('squat')
    expect(Number(el.getAttribute('data-ukc'))).toBeCloseTo(2.5192, 4)
    fireEvent.click(screen.getByRole('radio', { name: 'Confined channel' }))
    await waitFor(() => expect(Number(el.getAttribute('data-ukc'))).toBeCloseTo(1.3384, 4))
    expect(el).toHaveTextContent('Below your least')
  })
  it('tide: height at 07:00 and time of 2.0 m', async () => {
    await open(TideTool, 'tide?demo=1')
    const el = await ready('tide')
    expect(Number(el.getAttribute('data-cosine'))).toBeCloseTo(0.4 + (2.9 * (1 - Math.cos((Math.PI * 224) / 385))) / 2, 4)
    expect(el).toHaveTextContent('Rule of twelfths')
  })
  it('great circle: over the date line, with waypoints', async () => {
    await open(PassageScreen, 'great-circle?demo=1')
    const el = await ready('passage')
    expect(Number(el.getAttribute('data-distance'))).toBeLessThan(Number(el.getAttribute('data-rhumb')))
    expect(screen.getByTestId('nav-waypoints')).toHaveTextContent('Waypoints')
    fireEvent.click(screen.getByRole('radio', { name: 'Mercator' }))
    expect(screen.getByTestId('track-map')).toHaveAttribute('data-view', 'chart')
  })
})
