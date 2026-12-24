import { SOUND_SECONDS, type SoundKind, type SoundSignal, timeline } from '@/domain/colregs/signals'
import { reportError } from '@/data/platform/errorReporting'

/**
 * Whistle, bell and gong made on the device with Web Audio: no recordings, nothing to download. Every function starts
 * from a tap, as the WebView asks for sound.
 */
let context: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null
  context ??= new AudioContext()
  if (context.state === 'suspended') void context.resume().catch((err: unknown) => reportError(err, { source: 'colregs.audio' }))
  return context
}

/** A deep horn: two saw waves a little apart, softened, with the slow start and end of moving air. */
function whistle(ctx: AudioContext, out: AudioNode, hertz: number, start: number, seconds: number): void {
  const gain = ctx.createGain()
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(hertz * 2.2, start)
  filter.frequency.linearRampToValueAtTime(hertz * 6, start + 0.12)
  filter.Q.value = 0.8
  const [attack, release] = [0.07, 0.16]
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(0.32, start + attack)
  gain.gain.setValueAtTime(0.32, start + seconds - release)
  gain.gain.linearRampToValueAtTime(0, start + seconds)
  for (const [ratio, level] of [
    [1, 0.6],
    [1.006, 0.5],
    [1.5, 0.16],
  ] as const) {
    const osc = ctx.createOscillator()
    const part = ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.value = hertz * ratio
    part.gain.value = level
    osc.connect(part).connect(filter)
    osc.start(start)
    osc.stop(start + seconds + 0.05)
  }
  filter.connect(gain).connect(out)
}

/** One hit on metal: a few tones that do not fit each other, each dying away. */
function strike(ctx: AudioContext, out: AudioNode, base: number, partials: readonly (readonly [ratio: number, level: number, seconds: number])[], start: number, level: number): void {
  for (const [ratio, part, seconds] of partials) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = base * ratio
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(part * level, start + 0.004)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
    osc.connect(gain).connect(out)
    osc.start(start)
    osc.stop(start + seconds + 0.02)
  }
}

const BELL = [
  [1, 0.26, 1.1],
  [2, 0.2, 0.9],
  [2.76, 0.16, 0.6],
  [5.4, 0.1, 0.3],
] as const
const GONG = [
  [1, 0.34, 2.4],
  [1.48, 0.24, 1.9],
  [2.09, 0.18, 1.3],
  [2.94, 0.1, 0.8],
] as const

const BETWEEN_HITS: Record<'bell' | 'gong', number> = { bell: 0.22, gong: 0.42 }

function sound(ctx: AudioContext, out: AudioNode, kind: SoundKind, hertz: number, start: number): void {
  if (kind === 'short' || kind === 'prolonged') whistle(ctx, out, hertz, start, SOUND_SECONDS[kind])
  else if (kind === 'stroke') strike(ctx, out, 620, BELL, start, 1)
  else {
    // Rung rapidly for about five seconds.
    const every = BETWEEN_HITS[kind]
    for (let t = 0; t < SOUND_SECONDS[kind] - 0.1; t += every) strike(ctx, out, kind === 'bell' ? 620 : 118, kind === 'bell' ? BELL : GONG, start + t, 0.7)
  }
}

/** Sounds a signal from `from` seconds into it. Returns what silences it. */
export function playSignal(signal: Pick<SoundSignal, 'sounds' | 'gap'>, hertz: number, from = 0): () => void {
  try {
    const ctx = audio()
    if (!ctx) return () => undefined
    const out = ctx.createGain()
    out.connect(ctx.destination)
    const begin = ctx.currentTime + 0.03
    for (const s of timeline(signal)) {
      // A blast that has begun already is not sounded again half way.
      if (s.start >= from - 0.05) sound(ctx, out, s.kind, hertz, begin + Math.max(0, s.start - from))
    }
    return () => {
      const now = ctx.currentTime
      out.gain.setValueAtTime(out.gain.value, now)
      out.gain.linearRampToValueAtTime(0, now + 0.06)
      setTimeout(() => out.disconnect(), 120)
    }
  } catch (err) {
    reportError(err, { source: 'colregs.audio' })
    return () => undefined
  }
}
