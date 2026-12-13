/** Small helpers shared by the certificate and ship alert planners. */
import type { Ymd } from '@/domain/types'
import { parseYmd } from '@/domain/ymd'

/** 32-bit FNV-1a. */
export function fnv1a(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash >>> 0
}

/** The UTC instant of `hour`:00 ship time on `date` (ship clock = UTC + offset minutes). */
export function shipTimeToInstant(date: Ymd, hour: number, zoneOffsetMinutes: number): Date | null {
  const p = parseYmd(date)
  if (!p) return null
  return new Date(Date.UTC(p.year, p.month - 1, p.day, hour, 0, 0) - zoneOffsetMinutes * 60_000)
}
