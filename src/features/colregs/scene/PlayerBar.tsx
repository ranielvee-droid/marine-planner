import { useTranslation } from 'react-i18next'

import { Button, IconButton, Slider } from '@/design/components'
import { Pause, Play, RotateCcw, SkipBack } from '@/design/icons'

import type { Player } from './usePlayer'

export interface PlayerBarProps {
  player: Player
  end: number
  /** Step of the scrubber, in the units of `end`. */
  step: number
  /** The moment in words ("6 min"). */
  valueText: string
  /** What the scrubber moves through, when it is not time. */
  label?: string
  /** Moments marked on the scrubber. */
  ticks?: readonly number[]
}

/** Play, pause, play again, back to the start, and a scrubber to any moment. */
export function PlayerBar({ player, end, step, valueText, label, ticks }: PlayerBarProps) {
  const { t } = useTranslation('colregs')
  const { at, playing, ended, play, pause, seek } = player
  // The end is seldom a whole number of steps: the last step of the scrubber is the end itself.
  const scrub = (to: number): void => seek(to > end - step ? end : to)
  return (
    <div className="flex items-end gap-3 low:flex-wrap low:justify-between" data-testid="player" data-state={playing ? 'playing' : ended ? 'ended' : at > 0 ? 'paused' : 'ready'}>
      <Button leadingIcon={playing ? Pause : ended ? RotateCcw : Play} onClick={playing ? pause : play} className="min-w-28 shrink-0" data-testid="player-play">
        {t(playing ? 'player.pause' : ended ? 'player.again' : 'player.play')}
      </Button>
      <Slider label={label ?? t('player.time')} min={0} max={end} step={step} value={Math.min(end, Math.round(at / step) * step)} onChange={scrub} valueText={valueText} ticks={ticks} className="min-w-0 flex-1 low:order-first low:basis-full" data-testid="player-scrub" />
      <IconButton icon={SkipBack} label={t('player.start')} disabled={at === 0} onClick={() => seek(0)} data-testid="player-start" />
    </div>
  )
}
