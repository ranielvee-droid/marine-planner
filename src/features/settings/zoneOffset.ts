/** Ship time zone choices (Settings → Time): every offset in use, −12:00 to +14:00. */

/**
 * Every UTC offset in civil or nautical use, west to east, in minutes: the 27 whole-hour zones
 * plus the half- and three-quarter-hour ones (−09:30, −03:30, +03:30, +04:30, +05:30, +05:45,
 * +06:30, +08:45, +09:30, +10:30, +12:45).
 */
export const ZONE_OFFSETS: readonly number[] = [
  -720, -660, -600, -570, -540, -480, -420, -360, -300, -240, -210, -180, -120, -60, 0, 60, 120, 180, 210, 240, 270, 300, 330, 345, 360, 390, 420, 480, 525,
  540, 570, 600, 630, 660, 720, 765, 780, 840,
]

/** U+2212 MINUS SIGN: the typographic minus, the same width as `+` in the numeral face. */
export const MINUS = '−'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/** `+08:00`, `−03:30`, `±00:00`: the offset in the numeral face, with a true minus sign. */
export function zoneLabel(minutes: number): string {
  const total = Number.isFinite(minutes) ? Math.trunc(minutes) : 0
  const abs = Math.abs(total)
  const sign = total < 0 ? MINUS : total > 0 ? '+' : '±'
  return `${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`
}

/** `UTC+08:00` / `UTC−03:30` / `UTC±00:00`. */
export function zoneName(minutes: number): string {
  return `UTC${zoneLabel(minutes)}`
}

/**
 * The offsets to offer: the full list, plus a stored offset that is not on it (an older version
 * accepted any quarter hour), so the current value is always visible and selectable.
 */
export function zoneOptions(current: number): number[] {
  if (ZONE_OFFSETS.includes(current)) return [...ZONE_OFFSETS]
  return [...ZONE_OFFSETS, current].sort((a, b) => a - b)
}
