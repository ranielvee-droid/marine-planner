import { useEffect, useRef } from 'react'

import type { Run } from '@/domain/colregs/encounter'
import { SIGNALS } from '@/domain/colregs/signals'

import { playSignal } from './audio'
import { eventSignal } from './encounterWords'
import type { Player } from './scene/usePlayer'

/** The two whistles are heard apart: hers is the deeper one. */
const HERTZ = { own: 210, other: 140 } as const

/** Sounds the whistle signal of each manoeuvre as the playback comes to it. */
export function useEventSounds(run: Run, player: Player, on: boolean): void {
  const { at, playing } = player
  const last = useRef(0)
  const silence = useRef<(() => void)[]>([])
  useEffect(() => {
    const from = last.current
    last.current = at
    if (!on || !playing) return
    for (const event of run.events) {
      const signal = eventSignal(event)
      if (signal && event.at > from && event.at <= at) silence.current.push(playSignal(SIGNALS[signal], HERTZ[event.who ?? 'own']))
    }
  }, [at, playing, on, run])
  useEffect(() => {
    if (playing && on) return
    for (const stop of silence.current) stop()
    silence.current = []
  }, [playing, on])
  useEffect(
    () => () => {
      for (const stop of silence.current) stop()
    },
    [],
  )
}
