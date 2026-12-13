/** Ship time zone choices (Settings → Time). Parsing of typed offsets is `parseZoneOffset` in lib/dates. */
import { formatZoneOffsetShort, parseZoneOffset } from '@/lib/dates'

/** Common offsets in minutes, west to east (Americas, Atlantic, UTC, Europe/Gulf, India, Asia, Pacific). */
export const ZONE_PRESETS: readonly number[] = [-600, -480, -300, -180, 0, 60, 180, 240, 330, 480, 540, 600]

export const CUSTOM_ZONE = 'custom'

/** The chip value for a stored offset: a preset as its minutes, anything else as `custom`. */
export function zoneChoice(minutes: number): string {
  return ZONE_PRESETS.includes(minutes) ? String(minutes) : CUSTOM_ZONE
}

/** `+08`, `-05`, `+05:30`: the chip label (numeral face). */
export function zoneLabel(minutes: number): string {
  return formatZoneOffsetShort(minutes)
}

/** Every real zone offset is a whole quarter hour (+05:45, +08:45, -09:30). */
const ZONE_STEP_MINUTES = 15

/**
 * Typed offset → minutes, or null when it is not a valid offset within ±14:00 on a quarter hour
 * (`+05:17` is refused). Also accepts a bare signed or unsigned hour such as `8` or `-3.5`,
 * because that is how offsets are said aloud.
 */
export function parseCustomZone(text: string): number | null {
  const parsed = parseZoneOffset(text)
  if (parsed !== null) return parsed % ZONE_STEP_MINUTES === 0 ? parsed : null
  const trimmed = text.trim().replace('−', '-')
  if (!/^[+-]?\d{1,2}(\.\d{1,2})?$/.test(trimmed)) return null
  const minutes = Math.round(Number(trimmed) * 60)
  if (!Number.isFinite(minutes) || Math.abs(minutes) > 14 * 60 || minutes % ZONE_STEP_MINUTES !== 0) return null
  return minutes
}
