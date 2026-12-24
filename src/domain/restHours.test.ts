import { describe, expect, it } from 'vitest'

import { presetBlocks } from '@/data/repositories/watchSchedules'

import {
  DAY_MIN,
  REST_LIMITS,
  REST_RULES,
  WEEK_MIN,
  buildTimeline,
  checkDays,
  checkSpan,
  dayStart,
  firstBreachAhead,
  isWorkAt,
  normaliseWork,
  paintWork,
  placeDays,
  prepareTimeline,
  restBetween,
  stopWorkBy,
  sumWork,
  type RestRecord,
  type RestRule,
  type WorkBlock,
} from './restHours'
import { addDaysYmd } from './ymd'

const h = (hours: number): number => Math.round(hours * 60)
const work = (...spans: [number, number][]): WorkBlock[] => spans.map(([a, b]) => ({ startMin: h(a), endMin: h(b) }))
const DAY = '2026-12-10'
const plus = (n: number, from = DAY): string => addDaysYmd(from, n)!

/** Days in a row from `first`, all at the same offset. */
function run(list: (WorkBlock[] | null)[], first = DAY, offsetMinutes = 0): RestRecord[] {
  return list.map((w, i) => ({ day: plus(i, first), offsetMinutes, work: w }))
}
/** `n` days with the same work, then `last`. */
const after = (n: number, usual: WorkBlock[], ...last: WorkBlock[][]): RestRecord[] => run([...Array.from({ length: n }, () => usual), ...last])
const at = (day: string, hours: number, offset = 0): number => dayStart(day, offset)! + h(hours)
const FAR = at('2027-06-01', 0)
const states = (day: { checks: ReturnType<typeof checkSpan> | null }): Record<RestRule, string> =>
  Object.fromEntries(REST_RULES.map((r) => [r, day.checks?.[r].state ?? 'none'])) as Record<RestRule, string>

const OK = { day: 'ok', week: 'ok', split: 'ok', interval: 'ok' }

describe('no breach', () => {
  it.each(['4-8', '8-12', '12-4'] as const)('the %s watch, day after day', (preset) => {
    const days = checkDays(after(14, presetBlocks(preset)), FAR)
    const settled = days.slice(8, 13)
    for (const d of settled) {
      expect(d.state, d.source.day).toBe('ok')
      expect(d.rest).toBe(h(16))
      expect(d.checks?.week.value).toBe(h(112))
      expect(d.checks?.split.value).toBe(h(16))
    }
  })

  it('exactly the minimum: 14 h of work and 10 h of rest in one period, six days, then 17 h of rest', () => {
    // 6 × 10 h + 17 h = 77 h in 7 days.
    const list = Array.from({ length: 21 }, (_, i) => (i % 7 === 6 ? work([0, 7]) : work([0, 14])))
    const days = checkDays(run(list), FAR).slice(8, 19)
    for (const d of days) {
      expect(states(d), d.source.day).toEqual(OK)
      expect(d.checks?.week.value).toBe(REST_LIMITS.week)
      expect(d.checks?.interval.value).toBeLessThanOrEqual(REST_LIMITS.interval)
    }
    expect(days.some((d) => d.checks?.day.value === REST_LIMITS.day)).toBe(true)
  })

  it('10 h of rest as 6 h and 4 h meets the daily rules at any point of the day', () => {
    const days = checkDays(after(10, work([6, 13], [17, 24])), FAR)
    const d = days[8]!
    expect(d.checks?.day).toMatchObject({ state: 'ok', value: h(10) })
    expect(d.checks?.split).toMatchObject({ state: 'ok', value: h(10), longest: h(6) })
    expect(d.checks?.interval).toMatchObject({ state: 'ok', value: h(7) })
    // Ten hours a day is only 70 h in 7 days: the exception a flag may allow, a breach without it.
    expect(d.checks?.week).toMatchObject({ state: 'breach', value: h(70) })
  })

  it('a third rest is no breach when the two longest make the 10 h', () => {
    const d = checkDays(after(9, work([0, 4], [12, 16]), work([0, 4], [8, 10], [12, 16]), work([0, 4], [12, 16])), FAR)[9]!
    expect(states(d)).toEqual(OK)
    expect(d.checks?.split).toMatchObject({ value: h(12), longest: h(8) })
  })
})

describe('breaches', () => {
  it('rule 1: under 10 h in a 24 h that crosses midnight, although both calendar days have 10 h', () => {
    // Day A rests 00–10, day B rests 14–24: 10 h each, yet 28 h of work in between.
    const days = checkDays(after(8, work([10, 18]), work([10, 24]), work([0, 14])), FAR)
    expect(days[8]).toMatchObject({ rest: h(10) })
    expect(days[9]).toMatchObject({ rest: h(10), state: 'breach' })
    expect(days[9]!.checks?.day).toMatchObject({ state: 'breach', value: 0 })
    expect(days[9]!.checks?.interval).toMatchObject({ state: 'breach', value: h(28), at: at(plus(9), 0) })
  })

  it('rule 1: names the window and the minute it is broken', () => {
    // 4–8 watch with cargo work 08–12 and 13–16. By 15:00 the last 24 h hold 1 + 8 + 1 h of rest, then less.
    const usual = presetBlocks('4-8')
    const d = checkDays(after(8, usual, work([4, 12], [13, 20]), usual), FAR)[8]!
    expect(d.checks?.day).toMatchObject({ state: 'breach', value: h(9), at: at(plus(8), 15) })
    expect(d.checks?.day.to).toBe(at(plus(8), 16))
    expect(d.checks?.split).toMatchObject({ state: 'breach', value: h(9), longest: h(8), from: at(plus(7), 16) })
    expect(d.checks?.interval.state).toBe('ok')
  })

  it('rule 2: 76 h 30 min in 7 days is a breach, 77 h is not', () => {
    const steady = work([0, 6.5], [12, 18.5]) // 11 h of rest a day: 77 h
    expect(checkDays(after(16, steady), FAR)[12]!.checks?.week).toMatchObject({ state: 'ok', value: h(77) })
    const worse = checkDays(after(16, steady, work([0, 7], [12, 18.5]), steady), FAR)
    expect(worse[16]!.checks?.week).toMatchObject({ state: 'breach', value: h(76.5) })
  })

  it('rule 3: two rests of 5 h are 10 h, but neither is 6 h', () => {
    const d = checkDays(after(9, work([5, 12], [17, 24])), FAR)[7]!
    expect(d.checks?.day.state).toBe('ok')
    expect(d.checks?.split).toMatchObject({ state: 'breach', value: h(10), longest: h(5) })
  })

  it('rule 3: 6 h, 2 h and 2 h are 10 h in three periods', () => {
    const d = checkDays(after(9, work([6, 10], [12, 17], [19, 24])), FAR)[7]!
    expect(d.checks?.day).toMatchObject({ state: 'ok', value: h(10) })
    expect(d.checks?.split).toMatchObject({ state: 'breach', value: h(8), longest: h(6) })
  })

  it('rule 4: 14 h between two rests is allowed, 14 h 30 min is not', () => {
    const rest = work([8, 12])
    expect(checkDays(after(8, rest, work([6, 20]), rest), FAR)[8]!.checks?.interval).toMatchObject({ state: 'ok', value: h(14) })
    expect(checkDays(after(8, rest, work([6, 20.5]), rest), FAR)[8]!.checks?.interval).toMatchObject({ state: 'breach', value: h(14.5), at: at(plus(8), 20) })
  })

  it('a break of 30 min is not rest: it neither splits the work nor counts', () => {
    const rest = work([8, 12])
    const d = checkDays(after(8, rest, work([6, 13], [13.5, 20.5]), rest), FAR)[8]!
    expect(d.rest).toBe(h(9.5))
    expect(d.checks?.interval).toMatchObject({ state: 'breach', value: h(14.5) })
    const hour = checkDays(after(8, rest, work([6, 13], [14, 20.5]), rest), FAR)[8]!
    expect(hour.checks?.interval).toMatchObject({ state: 'ok' })
    expect(hour.rest).toBe(h(10.5))
  })
})

describe('the day a breach belongs to', () => {
  it('two rests in 24 h: the day the limit is passed, not the day the 24 h began', () => {
    // Watches 04–08 and 16–20, then a long day. The 24 h from 16:00 the evening before also fail, on the long day.
    const usual = presetBlocks('4-8')
    const days = checkDays(after(8, usual, work([4, 12], [13, 20]), usual), FAR)
    expect(days[7]!.state).toBe('ok')
    expect(days[8]!.state).toBe('breach')
    expect(days[9]!.checks?.split.state).toBe('ok')
  })

  it('the first breach ahead is the earliest one, not the worst', () => {
    const usual = presetBlocks('4-8')
    // Slightly too little rest on the 9th day, far too little on the 11th.
    const list = after(8, usual, work([4, 12], [13, 20]), usual, work([4, 24]), usual)
    const now = at(plus(8), 0)
    const line = prepareTimeline({ days: list, from: now - WEEK_MIN - 2 * DAY_MIN, to: now + WEEK_MIN, now })
    expect(firstBreachAhead(line)!.at).toBeLessThan(at(plus(9), 0))
  })
})

describe('time nobody recorded', () => {
  it('is never taken as rest: the first days need more of the record', () => {
    const days = checkDays(after(10, presetBlocks('8-12')), FAR)
    expect(states(days[0]!)).toMatchObject({ day: 'incomplete', week: 'incomplete' })
    expect(states(days[1]!)).toEqual({ ...OK, week: 'incomplete' })
    expect(days[1]!.state).toBe('incomplete')
    expect(days[7]!.state).toBe('ok')
  })

  it('a missing day makes its neighbours incomplete, and an unreadable one counts as missing', () => {
    const usual = presetBlocks('8-12')
    const list = Array.from({ length: 16 }, () => usual as WorkBlock[] | null)
    list[10] = null
    const days = checkDays(run(list), FAR)
    expect(days[10]).toMatchObject({ state: 'none', checks: null })
    expect(days[11]!.checks?.day.state).toBe('incomplete')
    expect(days[9]!.checks?.day.state).toBe('ok')
    // The 24 h from that evening's watch run into the missing day: what is not known is on that day.
    expect(days[9]!.checks?.split.state).toBe('ok')
    const gone = checkDays(run(list).filter((d) => d.work !== null), FAR)
    expect(gone.find((d) => d.source.day === plus(11))?.checks?.day.state).toBe('incomplete')
  })

  it('a breach that no missing record could undo is still a breach', () => {
    const d = checkDays(run([work([0, 16])]), FAR)[0]!
    expect(d.checks?.interval.state).toBe('breach')
    expect(d.checks?.day.state).toBe('breach')
    expect(d.state).toBe('breach')
  })
})

describe('the ship’s clock', () => {
  it('clocks back 1 h: the day has 25 h, and the extra hour is recorded', () => {
    const usual = presetBlocks('8-12')
    const west: RestRecord[] = [...run([usual, usual, usual], DAY, 480), ...run([usual, usual], plus(3), 420)]
    const placed = placeDays(west)
    expect(placed.map((p) => (p.end - p.start) / 60)).toEqual([24, 24, 25, 24, 24])
    expect(checkDays(west, FAR)[2]).toMatchObject({ length: h(25), rest: h(17), work: h(8) })
  })

  it('clocks forward 1 h: the day has 23 h and the lost hour is not rest', () => {
    const usual = presetBlocks('4-8')
    const east: RestRecord[] = [...run([usual, usual, usual], DAY, 480), ...run([usual, usual], plus(3), 540)]
    expect(checkDays(east, FAR)[2]).toMatchObject({ length: h(23), rest: h(15), work: h(8) })
  })

  it('the date line: a repeated date and a skipped date leave no gap', () => {
    const usual = presetBlocks('8-12')
    const eastbound: RestRecord[] = [...run([usual, usual], DAY, 720), ...run([usual, usual], plus(1), -720)]
    const p = placeDays(eastbound)
    expect(p.map((d) => d.source.day)).toEqual([DAY, plus(1), plus(1), plus(2)])
    for (let i = 1; i < p.length; i++) expect(p[i]!.start).toBe(p[i - 1]!.end)
    const westbound: RestRecord[] = [...run([usual, usual], DAY, -720), ...run([usual, usual], plus(3), 720)]
    const q = placeDays(westbound)
    for (let i = 1; i < q.length; i++) expect(q[i]!.start).toBe(q[i - 1]!.end)
    expect(checkDays(westbound, FAR)[2]!.checks?.day.state).toBe('ok')
  })

  it('zone offsets do not change the result', () => {
    const list = Array.from({ length: 10 }, () => work([4, 12], [13, 20]))
    const strip = (offset: number) => checkDays(run(list, DAY, offset), FAR).map((d) => [d.state, d.rest, ...REST_RULES.map((r) => d.checks?.[r].value)])
    expect(strip(480)).toEqual(strip(0))
    expect(strip(-570)).toEqual(strip(0))
  })
})

describe('before a breach', () => {
  const usual = presetBlocks('8-12')
  const days = after(9, usual)
  const today = plus(9)

  it('says until when the officer can work from now', () => {
    // Rested 12–20 yesterday and 00–08 today. The 24 h to 18:00 hold 18–20 and 00–08: 10 h. A minute later, less.
    const result = stopWorkBy([...days, { day: today, offsetMinutes: 0, work: work([8, 12]) }], at(today, 10))
    expect(result).toEqual({ state: 'ok', at: at(today, 18), rule: 'day', weekKnown: true })
  })

  it('leaves room for the 6 h of rest', () => {
    // Work 00–04 after a day off, rest 04–09, work again: 5 h taken, so 6 h must still fit in the 24 h from 00:00.
    const result = stopWorkBy([...after(9, []), { day: today, offsetMinutes: 0, work: work([0, 4], [9, 24]) }], at(today, 10))
    expect(result).toMatchObject({ state: 'ok', at: at(today, 18), rule: 'split' })
  })

  it('gives no time when the last 24 h are not recorded, and says when the week is not', () => {
    expect(stopWorkBy([], at(today, 10))).toEqual({ state: 'unknown' })
    expect(stopWorkBy([days[8]!], at(today, 10))).toEqual({ state: 'unknown' })
    const short = [days[8]!, { day: today, offsetMinutes: 0, work: work([8, 12]) }]
    expect(stopWorkBy(short, at(today, 10))).toMatchObject({ state: 'ok', weekKnown: false })
  })

  it('says a limit is broken already', () => {
    const long = [...days, { day: today, offsetMinutes: 0, work: work([0, 23]) }]
    expect(stopWorkBy(long, at(today, 20)).state).toBe('breached')
  })

  it('at the very limit the time is now, not a breach', () => {
    const rest = after(9, work([8, 12]))
    const now = at(today, 20)
    expect(stopWorkBy([...rest, { day: today, offsetMinutes: 0, work: work([6, 20]) }], now)).toMatchObject({ state: 'ok', at: now })
  })

  it('finds the first breach the watches ahead lead to', () => {
    // Worked 10–24 today; the 04–08 watch tomorrow breaks the 10 h: the 24 h to 04:00 hold 04–10 and 00–04.
    const watch = presetBlocks('4-8')
    const record = [...after(9, []), { day: today, offsetMinutes: 0, work: work([10, 24]) }]
    const now = at(today, 15)
    const line = prepareTimeline({ days: record, from: now - 9 * DAY_MIN, to: now + 9 * DAY_MIN, now, plan: { blocks: watch, offsetMinutes: 0 } })
    expect(firstBreachAhead(line)).toEqual({ rule: 'day', at: at(plus(10), 4) })
    const calm = prepareTimeline({ days: after(10, watch), from: now - 9 * DAY_MIN, to: now + 9 * DAY_MIN, now, plan: { blocks: watch, offsetMinutes: 0 } })
    expect(firstBreachAhead(calm)).toBeNull()
  })

  it('a breach later today is a forecast until it happens', () => {
    const watch = presetBlocks('4-8')
    const record = [...after(9, watch), { day: today, offsetMinutes: 0, work: work([4, 15], [16, 20]) }]
    // By 14:00 the last 24 h hold 14–16 and 20–04: 10 h.
    expect(checkDays(record, at(today, 13)).at(-1)?.state).toBe('forecast')
    expect(checkDays(record, at(today, 14.5)).at(-1)?.state).toBe('breach')
  })

  it('the day after a breach is not marked for a shortfall that is made good', () => {
    const watch = presetBlocks('8-12')
    const days2 = checkDays(after(9, watch, work([6, 20], [21, 24]), work([10, 12]), watch), FAR)
    expect(days2[9]!.checks?.day.state).toBe('breach')
    expect(days2[10]!.checks?.day.state).toBe('ok')
  })

  it('the plan fills only what is not recorded, and only after now', () => {
    const now = at(today, 10)
    const line = buildTimeline({ days: [{ day: today, offsetMinutes: 0, work: [] }], from: at(plus(8), 0), to: at(plus(11), 0), now, plan: { blocks: usual, offsetMinutes: 0 } })
    expect(line).toEqual([
      { start: at(plus(8), 0), end: at(today, 0), state: 'unknown' },
      { start: at(today, 0), end: at(plus(10), 8), state: 'rest' },
      { start: at(plus(10), 8), end: at(plus(10), 12), state: 'work' },
      { start: at(plus(10), 12), end: at(plus(10), 20), state: 'rest' },
      { start: at(plus(10), 20), end: at(plus(11), 0), state: 'work' },
    ])
  })
})

describe('editing a day', () => {
  it('paints work and rest and keeps the blocks tidy', () => {
    let day = paintWork([], h(4), h(8), 'work')
    day = paintWork(day, h(8), h(9), 'work')
    expect(day).toEqual(work([4, 9]))
    day = paintWork(day, h(6), h(5), 'rest')
    expect(day).toEqual(work([4, 5], [6, 9]))
    expect(sumWork(day)).toBe(h(4))
    expect(isWorkAt(day, h(4.5))).toBe(true)
    expect(isWorkAt(day, h(5))).toBe(false)
    expect(paintWork(day, 0, DAY_MIN, 'rest')).toEqual([])
  })

  it('drops damaged blocks and cuts at the end of the day', () => {
    expect(normaliseWork([{ startMin: 600, endMin: 500 }, { startMin: NaN, endMin: 3 }, { startMin: 1400, endMin: 9999 }], DAY_MIN)).toEqual([{ startMin: 1400, endMin: 1440 }])
  })
})

/** A plain, slow second implementation on half-hour cells, to check the engine against. */
describe('agrees with a cell-by-cell count on random records', () => {
  function random(seed: number): () => number {
    let s = seed
    return () => {
      s = (s * 1664525 + 1013904223) % 4294967296
      return s / 4294967296
    }
  }
  function record(seed: number, n: number): WorkBlock[][] {
    const next = random(seed)
    const cells: boolean[] = []
    let state = next() > 0.5
    while (cells.length < n * 48) {
      const len = state ? 1 + Math.floor(next() * 20) : 1 + Math.floor(next() * (next() > 0.4 ? 26 : 5))
      for (let i = 0; i < len; i++) cells.push(state)
      state = !state
    }
    return Array.from({ length: n }, (_, d) => normaliseWork(cells.slice(d * 48, d * 48 + 48).flatMap((w, i) => (w ? [{ startMin: i * 30, endMin: i * 30 + 30 }] : []))))
  }

  it('day, week, split and interval, on 60 records of 12 days', () => {
    let breaches = 0
    for (let seed = 1; seed <= 60; seed++) {
      const n = 12
      const list = record(seed, n)
      const days = checkDays(run(list), FAR)
      // Cells with breaks under 1 h turned into work.
      const raw = list.flatMap((w) => Array.from({ length: 48 }, (_, i) => isWorkAt(w, i * 30)))
      const cell = raw.map((w, i) => w || (i > 0 && i < raw.length - 1 && raw[i - 1]! && raw[i + 1]!))
      const rest = (a: number, b: number): number => cell.slice(a, b).filter((w) => !w).length * 30
      for (let d = 8; d < n - 1; d++) {
        const ends = Array.from({ length: 48 }, (_, i) => d * 48 + i + 1)
        const least = (cells: number, limit: number): number => {
          const v = [d * 48, ...ends].map((e) => rest(e - cells, e))
          const good = v.findIndex((x) => x >= limit)
          const madeGood = v[0]! < limit && good > 0 && v.slice(0, good + 1).every((x, i) => i === 0 || x >= v[i - 1]!)
          return Math.min(...v.slice(madeGood ? good : 0))
        }
        const longest = Math.max(
          0,
          ...ends.map((e) => {
            let s = e
            while (s > 0 && cell[s - 1]) s--
            return (e - s) * 30
          }),
        )
        // The two longest rests of the 24 h from cell `i`, if everything from cell `upTo` on were rest.
        const met = (i: number, upTo: number): boolean => {
          const lengths: number[] = []
          let open = 0
          for (let k = i; k <= i + 48; k++) {
            if (k < i + 48 && (k >= upTo || !cell[k])) open += 30
            else if (open) {
              if (open >= 60 || upTo === i + 48) lengths.push(open)
              open = 0
            }
          }
          lengths.sort((x, y) => y - x)
          return (lengths[0] ?? 0) + (lengths[1] ?? 0) >= 600 && (lengths[0] ?? 0) >= 360
        }
        let splitOk = true
        for (let i = (d - 1) * 48; i < d * 48 + 48; i++) {
          if (!cell[i] || cell[i - 1] || met(i, i + 48)) continue
          // The breach is in the cell whose work made it too late, whatever rest had followed.
          let k = i
          while (met(i, k + 1)) k++
          if (k >= d * 48 && k < d * 48 + 48) splitOk = false
        }
        const got = days[d]!.checks!
        const where = `seed ${seed}, day ${d}`
        expect(got.day.value, where).toBe(least(48, 600))
        expect(got.day.state, where).toBe(least(48, 600) < 600 ? 'breach' : 'ok')
        expect(got.week.value, where).toBe(least(336, 4620))
        expect(got.week.state, where).toBe(least(336, 4620) < 4620 ? 'breach' : 'ok')
        expect(got.interval.value, where).toBe(longest)
        expect(got.interval.state, where).toBe(longest > 840 ? 'breach' : 'ok')
        expect(got.split.state, where).toBe(splitOk ? 'ok' : 'breach')
        expect(days[d]!.rest, where).toBe(rest(d * 48, d * 48 + 48))
        if (days[d]!.state === 'breach') breaches++
      }
    }
    expect(breaches).toBeGreaterThan(30)
  })

  it('stopping work at the given time never breaks a daily rule, and half an hour more always does', () => {
    let checked = 0
    for (let seed = 1; seed <= 120; seed++) {
      const n = 10
      const days = run(record(seed, n))
      const now = at(plus(n), 0)
      const result = stopWorkBy(days, now)
      if (result.state !== 'ok') continue
      checked++
      const rules = (stop: number): RestRule[] => {
        const more = Array.from({ length: 3 }, (_, i) => ({ day: plus(n + i), offsetMinutes: 0, work: normaliseWork([{ startMin: -i * DAY_MIN, endMin: stop - now - i * DAY_MIN }], DAY_MIN) }))
        const line = prepareTimeline({ days: [...days, ...more], from: now - WEEK_MIN - 2 * DAY_MIN, to: now + 3 * DAY_MIN, now: FAR })
        const all = checkSpan(line, now, now + DAY_MIN)
        return REST_RULES.filter((r) => all[r].state === 'breach')
      }
      expect(rules(result.at), `seed ${seed}`).toEqual([])
      expect(rules(result.at + 30).length, `seed ${seed}`).toBeGreaterThan(0)
    }
    expect(checked).toBeGreaterThan(20)
  })

  it('counts rest and unknown time between two instants', () => {
    const line = prepareTimeline({ days: run([work([0, 4])]), from: at(DAY, -24), to: at(DAY, 24), now: FAR })
    expect(restBetween(line, at(DAY, -12), at(DAY, 24))).toEqual({ rest: h(20), unknown: h(12) })
  })
})
