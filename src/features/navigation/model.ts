/**
 * Routes, tool ids and the fictional demo inputs (`?demo=1`) of the Navigation tab.
 */
import type { NavLogKind } from '@/domain/types'

export const NAV_BASE = '/navigation'

export type ToolId = 'sight' | 'fix' | 'sunAzimuth' | 'amplitude' | 'bodyAzimuth' | 'almanac' | 'log' | 'sunMoon' | 'noon' | 'polaris' | 'stars' | 'cpa' | 'squat' | 'tide' | 'passage'

export const TOOL_PATHS: Record<ToolId, string> = {
  sight: '/navigation/sight',
  fix: '/navigation/fix',
  sunAzimuth: '/navigation/sun-azimuth',
  amplitude: '/navigation/amplitude',
  bodyAzimuth: '/navigation/body-azimuth',
  almanac: '/navigation/almanac',
  log: '/navigation/log',
  sunMoon: '/navigation/sun-moon',
  noon: '/navigation/noon',
  polaris: '/navigation/polaris',
  stars: '/navigation/stars',
  cpa: '/navigation/cpa',
  squat: '/navigation/squat',
  tide: '/navigation/tide',
  passage: '/navigation/great-circle',
}

export const NAV_SETTINGS_PATH = '/navigation/settings'

export function logEntryPath(id: string): string {
  return `${TOOL_PATHS.log}/${encodeURIComponent(id)}`
}

/** The tool that made a log entry. */
export const KIND_TOOL: Record<NavLogKind, ToolId> = {
  sight: 'sight',
  fix: 'fix',
  sunAzimuth: 'sunAzimuth',
  amplitude: 'amplitude',
  bodyAzimuth: 'bodyAzimuth',
  noon: 'noon',
  polaris: 'polaris',
}

/** True when the URL asks for the fictional worked example (`?demo=1`). */
export function isDemo(search: string): boolean {
  try {
    const value = new URLSearchParams(search).get('demo')
    return value === '1' || value === 'true'
  } catch {
    return false
  }
}

/**
 * Fictional worked examples, the same as the navigation core's own tests (src/lib/astro/*.test.ts), so
 * a screenshot or a demo shows numbers that were checked against an independent ephemeris. The sextant
 * altitudes were simulated from a known position: they are not observations.
 */
export const DEMO = {
  sight: {
    body: 'sun',
    limb: 'lower',
    date: '2026-06-21',
    clock: '08:30:00',
    lat: { text: '36 20.0', hemisphere: 'N' },
    lon: { text: '015 30.0', hemisphere: 'W' },
    hs: '30 26.6',
    heightOfEyeM: '15',
    indexErrorMin: '1.2',
  },
  fix: {
    date: '2026-01-15',
    clock: '20:20:00',
    lat: { text: '25 09.0', hemisphere: 'N' },
    lon: { text: '030 12.0', hemisphere: 'W' },
    heightOfEyeM: '18',
    indexErrorMin: '0.0',
    sights: [
      { body: 'star:Capella', hs: '45 41.8' },
      { body: 'star:Diphda', hs: '43 26.6' },
      { body: 'star:Markab', hs: '48 06.7' },
      { body: 'star:Aldebaran', hs: '52 47.4' },
    ],
  },
  sunAzimuth: {
    date: '2026-06-21',
    clock: '08:30:00',
    lat: { text: '36 15.0', hemisphere: 'N' },
    lon: { text: '015 24.0', hemisphere: 'W' },
    gyro: '080.6',
    compass: '084.0',
    variation: '4.5 W',
  },
  amplitude: {
    date: '2026-08-10',
    clock: '22:28:40',
    lat: { text: '20 00.0', hemisphere: 'N' },
    lon: { text: '060 00.0', hemisphere: 'W' },
    gyro: '287.2',
    heightOfEyeM: '25',
    event: 'setting',
  },
  bodyAzimuth: {
    body: 'jupiter',
    date: '2026-01-15',
    clock: '20:20:00',
    lat: { text: '25 00.0', hemisphere: 'N' },
    lon: { text: '030 00.0', hemisphere: 'W' },
    gyro: '072.0',
  },
  sunMoon: { date: '2026-09-08', lat: { text: '14 30.0', hemisphere: 'N' }, lon: { text: '120 30.0', hemisphere: 'E' }, zd: '-8' },
  noon: {
    date: '2026-06-21',
    clock: '10:00:00',
    lat: { text: '40 00.0', hemisphere: 'N' },
    lon: { text: '020 00.0', hemisphere: 'W' },
    course: '250',
    speed: '15',
    hs: '73 26.4',
    heightOfEyeM: '18',
    indexErrorMin: '1.5',
  },
  polaris: {
    date: '2026-03-03',
    clock: '20:00:00',
    lat: { text: '25 00.0', hemisphere: 'N' },
    lon: { text: '030 00.0', hemisphere: 'W' },
    hs: '25 28.0',
    heightOfEyeM: '18',
    indexErrorMin: '0.0',
    gyro: '000.9',
  },
  stars: { date: '2026-01-15', clock: '20:20:00', lat: { text: '25 09.0', hemisphere: 'N' }, lon: { text: '030 12.0', hemisphere: 'W' } },
  cpa: { course: '000', speed: '12', range1: '8.0', bearing1: '045', range2: '6.5', bearing2: '044', interval: '6', trialCourse: 60, limit: '1' },
  squat: { depth: '14.0', tide: '1.5', draught: '11.5', cb: '0.82', speed: '12', allowance: '0.3', minimum: '2.0' },
  tide: { firstTime: '03:16', firstHeight: '0.4', secondTime: '09:41', secondHeight: '3.3', at: '07:00', height: '2.0' },
  passage: { from: { lat: { text: '37 42.0', hemisphere: 'N' }, lon: { text: '123 04.0', hemisphere: 'W' } }, to: { lat: { text: '34 50.0', hemisphere: 'N' }, lon: { text: '139 53.0', hemisphere: 'E' } }, leg: '500', speed: '14' },
} as const

/**
 * The five instants of the almanac check (docs/navigation/almanac-check.md, owner's rule: 5 dates within
 * 0.2′ of the Nautical Almanac). Whole hours, so the printed hourly line is read without interpolation.
 */
export const ALMANAC_CHECK_DATES: readonly { date: string; clock: string }[] = [
  { date: '2026-01-15', clock: '00:00:00' },
  { date: '2026-04-10', clock: '06:00:00' },
  { date: '2026-06-21', clock: '12:00:00' },
  { date: '2026-09-23', clock: '18:00:00' },
  { date: '2026-12-15', clock: '12:00:00' },
]
