/**
 * TEST-ONLY: the instants used by the validation tests, the DE421 reference fixture and the
 * almanac-check report. Keep in step with make-de421-reference.py.
 */

/** 42 dates spread evenly over 2024-01-01 … 2030-12-31, each at 00, 06, 12 and 18 UT (168 instants). */
export function crossCheckInstants(): Date[] {
  const start = Date.UTC(2024, 0, 1)
  const out: Date[] = []
  for (let i = 0; i < 42; i++) {
    const day = Math.round((i * 2556) / 41)
    for (const h of [0, 6, 12, 18]) out.push(new Date(start + day * 86_400_000 + h * 3_600_000))
  }
  return out
}

/** The 5 fixed instants of docs/navigation/almanac-check.md (whole hours: no almanac interpolation). */
export const ALMANAC_CHECK_INSTANTS: readonly Date[] = [
  new Date(Date.UTC(2026, 0, 15, 0)),
  new Date(Date.UTC(2026, 3, 10, 6)),
  new Date(Date.UTC(2026, 5, 21, 12)),
  new Date(Date.UTC(2026, 8, 23, 18)),
  new Date(Date.UTC(2026, 11, 15, 12)),
]

/** Stars in the 5-date table and the star cross-check sample (spread in SHA and declination). */
export const TABLE_STARS = ['Sirius', 'Canopus', 'Arcturus', 'Vega', 'Rigil Kentaurus', 'Achernar', 'Kochab', 'Polaris'] as const
