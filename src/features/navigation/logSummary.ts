/**
 * How a saved navigation result reads: its title, its key result in one line, and its figures as label and
 * value pairs. Shared by the log list, the entry detail and the CSV and PDF exports, so they always agree.
 * Figures are formatted by the navigation core (passed in, as it is loaded lazily).
 */
import type { TFunction } from 'i18next'

import type { NavLogEntry, NavLogKind } from '@/domain/types'

import type { Astro } from './astro'

export type BodyNameFn = (id: string | null | undefined) => string

function num(entry: NavLogEntry, key: string): number | null {
  const v = entry.results[key]
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function text(entry: NavLogEntry, key: string): string | null {
  const v = entry.results[key]
  return typeof v === 'string' ? v : null
}

export function entryTitle(entry: NavLogEntry, t: TFunction, bodyName: BodyNameFn): string {
  switch (entry.kind) {
    case 'sight':
      return t('navigation:log.titles.sight', { body: bodyName(entry.body) })
    case 'fix': {
      const lines = num(entry, 'lines') ?? 0
      return entry.results.running === true ? t('navigation:log.titles.runningFix', { count: lines }) : t('navigation:log.titles.fix', { count: lines })
    }
    case 'sunAzimuth':
      return t('navigation:log.titles.sunAzimuth')
    case 'amplitude':
      return t('navigation:log.titles.amplitude')
    case 'bodyAzimuth':
      return t('navigation:log.titles.bodyAzimuth', { body: bodyName(entry.body) })
    case 'noon':
      return t('navigation:log.titles.noon')
    case 'polaris':
      return t('navigation:log.titles.polaris')
  }
}

export function kindLabel(kind: NavLogKind, t: TFunction): string {
  return t(`navigation:log.kinds.${kind}`)
}

/** The gyro error as the Readout shows it: "1.4° Low", "Nil". */
function gyroText(entry: NavLogEntry, t: TFunction): string | null {
  const err = num(entry, 'gyroErrorDeg')
  if (err === null) return null
  const name = text(entry, 'gyroErrorName')
  if (name === 'NIL') return t('navigation:gyro.nil')
  return `${Math.abs(err).toFixed(1)}° ${name === 'LOW' ? t('navigation:gyro.low') : t('navigation:gyro.high')}`
}

/** The key result in one line: "4.1 nm Toward", "1.4° Low", or the fix position. */
export function entryResult(entry: NavLogEntry, astro: Astro, t: TFunction): string {
  if (entry.kind === 'sight') {
    const i = num(entry, 'interceptNm')
    if (i === null) return ''
    return `${Math.abs(i).toFixed(1)} nm ${text(entry, 'direction') === 'away' ? t('navigation:sight.away') : t('navigation:sight.toward')}`
  }
  if (entry.kind === 'fix') {
    const lat = num(entry, 'lat')
    const lon = num(entry, 'lon')
    return lat === null || lon === null ? '' : `${astro.formatLat(lat)}  ${astro.formatLon(lon)}`
  }
  if (entry.kind === 'noon' || entry.kind === 'polaris') {
    const lat = num(entry, 'lat')
    return lat === null ? '' : astro.formatLat(lat)
  }
  return gyroText(entry, t) ?? ''
}

export function entryPosition(entry: NavLogEntry, astro: Astro): string {
  return entry.lat === null || entry.lon === null ? '' : `${astro.formatLat(entry.lat)}  ${astro.formatLon(entry.lon)}`
}

/** Every key figure of the entry as label and value. */
export function entryFacts(entry: NavLogEntry, astro: Astro, t: TFunction, bodyName: BodyNameFn): { id: string; label: string; value: string }[] {
  const out: { id: string; label: string; value: string }[] = []
  const add = (id: string, label: string, value: string | null) => {
    if (value !== null && value !== '') out.push({ id, label, value })
  }
  const deg = (key: string) => {
    const v = num(entry, key)
    return v === null ? null : astro.formatDM(v)
  }
  const brg = (key: string, decimals = 1) => {
    const v = num(entry, key)
    return v === null ? null : astro.formatBearing(v, decimals)
  }
  add('time', t('navigation:log.facts.time'), astro.formatUtc(new Date(entry.observedAt)))
  add('position', entry.kind === 'fix' ? t('navigation:log.facts.fix') : entry.kind === 'sight' || entry.kind === 'noon' || entry.kind === 'polaris' ? t('navigation:log.facts.dr') : t('navigation:log.facts.position'), entryPosition(entry, astro))
  if (entry.body) add('body', t('navigation:log.facts.body'), bodyName(entry.body))
  switch (entry.kind) {
    case 'sight': {
      add('intercept', t('navigation:sight.intercept'), entryResult(entry, astro, t))
      add('ho', t('navigation:sight.ho'), deg('ho'))
      add('hc', t('navigation:sight.hc'), deg('hc'))
      add('zn', t('navigation:sight.zn'), brg('zn'))
      const lat = num(entry, 'lopLat')
      const lon = num(entry, 'lopLon')
      if (lat !== null && lon !== null) add('ip', t('navigation:sight.interceptPoint'), `${astro.formatLat(lat)}  ${astro.formatLon(lon)}`)
      break
    }
    case 'fix': {
      const minCut = num(entry, 'minAngleOfCutDeg')
      const maxCut = num(entry, 'maxAngleOfCutDeg')
      if (minCut !== null && maxCut !== null) add('cut', t('navigation:fix.anglesOfCut'), `${minCut.toFixed(0)}° / ${maxCut.toFixed(0)}°`)
      const a = num(entry, 'semiMajorNm')
      const b = num(entry, 'semiMinorNm')
      if (a !== null && b !== null) add('ellipse', text(entry, 'ellipseBasis') === 'assumed' ? t('navigation:fix.ellipseAssumed') : t('navigation:fix.ellipse'), `${a.toFixed(2)} × ${b.toFixed(2)} nm`)
      add('axis', t('navigation:fix.ellipseAxis'), brg('ellipseOrientationDeg', 0))
      break
    }
    case 'noon':
    case 'polaris': {
      add('latitude', t('navigation:position.lat'), entryResult(entry, astro, t))
      add('ho', t('navigation:sight.ho'), deg('ho'))
      const d = num(entry, 'latDifferenceMin')
      if (d !== null) add('difference', t('navigation:noon.difference'), `${Math.abs(d).toFixed(1)}′ ${d < 0 ? 'S' : 'N'}`)
      add('true', t('navigation:gyro.trueBearing'), brg('trueBearing'))
      if (num(entry, 'gyroErrorDeg') !== null) add('gyroError', t('navigation:gyro.error'), gyroText(entry, t))
      break
    }
    default: {
      add('gyroError', t('navigation:gyro.error'), gyroText(entry, t))
      add('true', t('navigation:gyro.trueBearing'), brg('trueBearing'))
      add('gyro', t('navigation:gyro.gyroBearing'), brg('gyroBearing'))
      if (entry.kind === 'amplitude') {
        const conv = text(entry, 'convention')
        if (conv) add('convention', t('navigation:amplitude.conventionLabel'), conv === 'celestial' ? t('navigation:amplitude.conventions.celestial') : t('navigation:amplitude.conventions.lowerLimbHalfDiameter'))
        add('amp', t('navigation:amplitude.amplitude'), text(entry, 'amplitudeName'))
        const c = num(entry, 'correctionDeg')
        if (c !== null && conv !== 'celestial') add('correction', t('navigation:amplitude.correction'), astro.formatSignedDeg(c, 2))
      }
      const ce = num(entry, 'compassErrorDeg')
      const dev = num(entry, 'deviationDeg')
      const named = (v: number) => (Math.abs(v) < 0.05 ? t('navigation:gyro.nil') : `${Math.abs(v).toFixed(1)}° ${v > 0 ? 'E' : 'W'}`)
      if (ce !== null) add('ce', t('navigation:compass.error'), named(ce))
      if (dev !== null) add('dev', t('navigation:compass.deviation'), named(dev))
    }
  }
  return out
}
