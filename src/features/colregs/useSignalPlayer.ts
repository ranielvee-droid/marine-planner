import { useCallback, useEffect, useRef, useState } from 'react'

import { type SoundSignal, WHISTLES, signalSeconds } from '@/domain/colregs/signals'

import { playSignal } from './audio'
import { usePlayer } from './scene/usePlayer'

type Sounds = Pick<SoundSignal, 'sounds' | 'gap'>

export interface SignalPlayer {
  /** Key of the signal that plays or played last. */
  id: string | null
  at: number
  playing: boolean
  /** Sounds a signal from its start, or stops it when it is the one that plays. */
  toggle: (id: string, signal: Sounds, hertz?: number) => void
}

/** One signal at a time out of a list, heard and followed in time. */
export function useSignalPlayer(): SignalPlayer {
  const [now, setNow] = useState<{ id: string; seconds: number } | null>(null)
  const { at, playing, play, pause, seek } = usePlayer({ end: (now?.seconds ?? 0) + 0.3, rate: 1, step: 0.5 })
  const silence = useRef<(() => void) | null>(null)
  const hush = useCallback(() => {
    silence.current?.()
    silence.current = null
  }, [])
  // Stopped, ended, or the app went to the background.
  useEffect(() => {
    if (!playing) hush()
  }, [playing, hush])
  useEffect(() => hush, [hush])
  const toggle = (id: string, signal: Sounds, hertz: number = WHISTLES[1].hertz): void => {
    if (playing && now?.id === id) {
      pause()
      return
    }
    hush()
    setNow({ id, seconds: signalSeconds(signal) })
    seek(0)
    play()
    silence.current = playSignal(signal, hertz)
  }
  return { id: now?.id ?? null, at, playing, toggle }
}
