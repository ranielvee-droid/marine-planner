import { describe, expect, it } from 'vitest'

import { SIGNALS, SIGNAL_GROUPS, SIGNAL_IDS, SOUND_SECONDS, WHISTLES, signalSeconds, timeline } from './signals'

const pattern = (id: (typeof SIGNAL_IDS)[number]): string => SIGNALS[id].sounds.map((s) => ({ short: 'S', prolonged: 'P', bell: 'b', gong: 'g', stroke: '.' })[s]).join('')

describe('sound signals', () => {
  it('have the blasts of Rules 34 and 35', () => {
    expect(Object.fromEntries(SIGNAL_IDS.map((id) => [id, pattern(id)]))).toEqual({
      toStarboard: 'S',
      toPort: 'SS',
      astern: 'SSS',
      doubt: 'SSSSS',
      overtakeStarboard: 'PPS',
      overtakePort: 'PPSS',
      overtakeAgree: 'PSPS',
      bend: 'P',
      making: 'P',
      stopped: 'PP',
      hampered: 'PSS',
      towed: 'PSSS',
      pilotId: 'SSSS',
      anchorBell: 'b',
      anchorGong: 'bg',
      anchorWarning: 'SPS',
      agroundBell: '...b...',
    })
  })
  it('last as long as Rule 32 says', () => {
    expect(SOUND_SECONDS.short).toBe(1)
    expect(SOUND_SECONDS.prolonged).toBeGreaterThanOrEqual(4)
    expect(SOUND_SECONDS.prolonged).toBeLessThanOrEqual(6)
    expect(SOUND_SECONDS.bell).toBe(5)
  })
  it('return in fog every 2 minutes, at anchor and aground every minute', () => {
    expect(['making', 'stopped', 'hampered', 'towed'].map((id) => SIGNALS[id as 'making'].every)).toEqual([120, 120, 120, 120])
    expect(['anchorBell', 'anchorGong', 'agroundBell'].map((id) => SIGNALS[id as 'making'].every)).toEqual([60, 60, 60])
  })
  it('follow each other without overlap', () => {
    for (const id of SIGNAL_IDS) {
      const line = timeline(SIGNALS[id])
      line.slice(1).forEach((s, i) => expect(s.start).toBeCloseTo(line[i]!.start + line[i]!.seconds + SIGNALS[id].gap))
      expect(signalSeconds(SIGNALS[id])).toBeLessThan(18)
    }
    // Two prolonged blasts stand about 2 seconds apart.
    expect(timeline(SIGNALS.stopped)[1]!.start - SOUND_SECONDS.prolonged).toBe(2)
  })
  it('every group has signals', () => {
    for (const g of SIGNAL_GROUPS) expect(SIGNAL_IDS.some((id) => SIGNALS[id].group === g)).toBe(true)
  })
  it('a longer ship has a lower whistle, inside the band of Annex III', () => {
    for (const w of WHISTLES) expect(w.hertz >= w.band[0] && w.hertz <= w.band[1]).toBe(true)
    expect(WHISTLES.map((w) => w.hertz)).toEqual([...WHISTLES.map((w) => w.hertz)].sort((a, b) => a - b))
  })
})
