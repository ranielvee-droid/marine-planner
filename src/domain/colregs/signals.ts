/** Sound signals (COLREGs Part D): their blasts, and when each one starts. The sound itself is made in `features/colregs/audio.ts`. */

/** A short blast lasts about 1 second, a prolonged one 4 to 6 (Rule 32). A stroke is one hit on the bell. */
export type SoundKind = 'short' | 'prolonged' | 'bell' | 'gong' | 'stroke'

export const SOUND_SECONDS: Record<SoundKind, number> = { short: 1, prolonged: 4.5, bell: 5, gong: 5, stroke: 0.9 }

export const SIGNAL_GROUPS = ['sight', 'channel', 'fog', 'anchor'] as const
export type SignalGroup = (typeof SIGNAL_GROUPS)[number]

export const SIGNAL_IDS = [
  'toStarboard',
  'toPort',
  'astern',
  'doubt',
  'overtakeStarboard',
  'overtakePort',
  'overtakeAgree',
  'bend',
  'making',
  'stopped',
  'hampered',
  'towed',
  'pilotId',
  'anchorBell',
  'anchorGong',
  'anchorWarning',
  'agroundBell',
] as const
export type SignalId = (typeof SIGNAL_IDS)[number]

export interface SoundSignal {
  id: SignalId
  group: SignalGroup
  rule: 34 | 35
  sounds: readonly SoundKind[]
  /** Seconds of silence between two sounds. */
  gap: number
  /** The longest time until it has to be sounded again, seconds; null for a signal given once. */
  every: number | null
}

const signal = (id: SignalId, group: SignalGroup, sounds: readonly SoundKind[], every: number | null = null, gap = 1): SoundSignal => ({ id, group, rule: group === 'sight' || group === 'channel' ? 34 : 35, sounds, gap, every })

const SIGNAL_LIST: readonly SoundSignal[] = [
  signal('toStarboard', 'sight', ['short']),
  signal('toPort', 'sight', ['short', 'short']),
  signal('astern', 'sight', ['short', 'short', 'short']),
  // Rapid: the blasts follow each other closely.
  signal('doubt', 'sight', ['short', 'short', 'short', 'short', 'short'], null, 0.35),
  signal('overtakeStarboard', 'channel', ['prolonged', 'prolonged', 'short']),
  signal('overtakePort', 'channel', ['prolonged', 'prolonged', 'short', 'short']),
  signal('overtakeAgree', 'channel', ['prolonged', 'short', 'prolonged', 'short']),
  signal('bend', 'channel', ['prolonged']),
  signal('making', 'fog', ['prolonged'], 120),
  signal('stopped', 'fog', ['prolonged', 'prolonged'], 120, 2),
  signal('hampered', 'fog', ['prolonged', 'short', 'short'], 120),
  signal('towed', 'fog', ['prolonged', 'short', 'short', 'short'], 120),
  signal('pilotId', 'fog', ['short', 'short', 'short', 'short']),
  signal('anchorBell', 'anchor', ['bell'], 60),
  signal('anchorGong', 'anchor', ['bell', 'gong'], 60, 0.4),
  signal('anchorWarning', 'anchor', ['short', 'prolonged', 'short']),
  signal('agroundBell', 'anchor', ['stroke', 'stroke', 'stroke', 'bell', 'stroke', 'stroke', 'stroke'], 60, 0.5),
]

export const SIGNALS: Readonly<Record<SignalId, SoundSignal>> = Object.fromEntries(SIGNAL_LIST.map((s) => [s.id, s])) as Record<SignalId, SoundSignal>

export interface TimedSound {
  kind: SoundKind
  start: number
  seconds: number
}

export function timeline(signalSounds: Pick<SoundSignal, 'sounds' | 'gap'>): TimedSound[] {
  let start = 0
  return signalSounds.sounds.map((kind) => {
    const timed = { kind, start, seconds: SOUND_SECONDS[kind] }
    start += timed.seconds + signalSounds.gap
    return timed
  })
}

export function signalSeconds(signalSounds: Pick<SoundSignal, 'sounds' | 'gap'>): number {
  const last = timeline(signalSounds).at(-1)
  return last ? last.start + last.seconds : 0
}

/** The pitch of a whistle follows the length of the ship (Annex III): the longer she is, the lower it sounds. */
export const WHISTLES = [
  { id: 'from200', hertz: 110, band: [70, 200] },
  { id: 'from75', hertz: 210, band: [130, 350] },
  { id: 'under75', hertz: 420, band: [250, 700] },
] as const
export type WhistleId = (typeof WHISTLES)[number]['id']
