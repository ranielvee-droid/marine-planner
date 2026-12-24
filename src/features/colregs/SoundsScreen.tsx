import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Button, Card, Figures, ListGroup, PageContainer, Segmented } from '@/design/components'
import { cn } from '@/design/cn'
import { ICON_SIZES, ICON_STROKE, Pause, Play, RotateCcw, ScrollText, Volume2 } from '@/design/icons'
import { SIGNALS, SIGNAL_GROUPS, SIGNAL_IDS, type SignalId, WHISTLES, type WhistleId, signalSeconds } from '@/domain/colregs/signals'

import { playSignal } from './audio'
import { rulePath } from './model'
import { SignalBars } from './scene/SignalBars'
import { SoundStage } from './scene/SoundStage'
import { usePlayer } from './scene/usePlayer'

/** Rings and the last echo go on this long after the last blast, seconds. */
const TAIL = 1.4
/** All rows share one scale: the longest signal fills the width. */
const SPAN = Math.max(...SIGNAL_IDS.map((id) => signalSeconds(SIGNALS[id])))

/** Sound signals (`/study/colregs/sounds`): heard, seen as bars in time, and shown by the ship that gives them. */
export default function SoundsScreen() {
  const { t } = useTranslation('colregs')
  const navigate = useNavigate()
  const [id, setId] = useState<SignalId>('toStarboard')
  const [whistle, setWhistle] = useState<WhistleId>('from75')
  const signal = SIGNALS[id]
  const player = usePlayer({ end: signalSeconds(signal) + TAIL, rate: 1, step: 0.5 })
  const { at, playing, ended, play, pause, seek } = player
  const silence = useRef<(() => void) | null>(null)

  const hush = useCallback(() => {
    silence.current?.()
    silence.current = null
  }, [])
  // Paused, ended, or the app went to the background.
  useEffect(() => {
    if (!playing) hush()
  }, [playing, hush])
  useEffect(() => hush, [hush])

  const sound = (next: SignalId, from = 0, pitch: WhistleId = whistle): void => {
    hush()
    silence.current = playSignal(SIGNALS[next], WHISTLES.find((w) => w.id === pitch)!.hertz, from)
  }
  const start = (next: SignalId): void => {
    setId(next)
    seek(0)
    play()
    sound(next)
  }
  const toggle = (): void => {
    if (playing) pause()
    else {
      play()
      sound(id, ended ? 0 : at)
    }
  }
  const usesWhistle = signal.sounds.some((s) => s === 'short' || s === 'prolonged')

  return (
    <PageContainer variant="dashboard" className="grid grid-cols-1 items-start gap-4 expanded:grid-cols-[minmax(0,1fr)_minmax(320px,44%)] expanded:gap-5" data-testid="sounds" data-signal={id}>
      <Card as="section" padding="none" className="sticky top-0 z-10 min-w-0 [@media(max-height:599px)_and_(max-width:839px)]:static overflow-hidden shadow-(--shadow-soft-raised-2) expanded:shadow-(--shadow-soft-raised-1)" aria-label={t('sounds.stage')}>
        <div className="h-[clamp(150px,24dvh,240px)] overflow-hidden expanded:h-[clamp(170px,40dvh,400px)]">
          <SoundStage id={id} at={at} playing={playing} label={t(`signal.${id}.name`)} />
        </div>
        <div className="flex flex-col gap-3 px-5 pt-3 pb-4">
          <div className="min-h-18" aria-live="polite">
            <h2 className="text-title font-strong text-pretty text-text expanded:text-headline" data-testid="sounds-name">
              {t(`signal.${id}.name`)}
            </h2>
            <p className="mt-0.5 text-body text-text-muted">{t(`signal.${id}.sounds`)}</p>
          </div>
          <div className="flex items-center gap-4">
            <Button leadingIcon={playing ? Pause : at > 0 ? RotateCcw : Volume2} onClick={toggle} className="min-w-28 shrink-0" data-testid="sounds-play">
              {t(playing ? 'player.pause' : at > 0 ? 'player.again' : 'player.play')}
            </Button>
            <SignalBars signal={signal} at={at > 0 ? at : undefined} className="h-8 min-w-0 flex-1" />
          </div>
          <div className="hidden flex-col gap-3 expanded:flex">
            <p className="max-w-[60ch] text-body text-text">
              <Figures text={t(`signal.${id}.note`)} /> {signal.every ? <Figures text={t(signal.every === 60 ? 'sounds.everyMinute' : 'sounds.everyTwo')} /> : null}
            </p>
            <div>
              <Button variant="tonal" leadingIcon={ScrollText} onClick={() => void navigate(rulePath(String(signal.rule)))} data-testid="sounds-rule">
                {t('openRule', { rule: signal.rule })}
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Segmented<WhistleId>
            label={t('sounds.length')}
            options={WHISTLES.map((w) => ({ value: w.id, label: t(`sounds.whistle.${w.id}`) }))}
            value={whistle}
            onChange={(next) => {
              setWhistle(next)
              if (usesWhistle) {
                seek(0)
                play()
                sound(id, 0, next)
              }
            }}
            appearance="track"
          />
          <p className="px-1 text-label text-text-muted">
            <Figures text={t('sounds.lengthHint')} />
          </p>
        </div>
        {SIGNAL_GROUPS.map((group) => (
          <section key={group} aria-labelledby={`sounds-${group}`} className="flex flex-col gap-2">
            <h2 id={`sounds-${group}`} className="px-1 text-title font-strong text-text">
              {t(`sounds.group.${group}`)}
            </h2>
            <ListGroup inset={false} label={t(`sounds.group.${group}`)}>
              {SIGNAL_IDS.filter((s) => SIGNALS[s].group === group).map((s) => {
                const here = s === id
                const on = here && playing
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => (on ? pause() : start(s))}
                    aria-pressed={on}
                    data-press="sink"
                    data-testid={`signal-${s}`}
                    className={cn('flex min-h-18 w-full cursor-pointer items-center gap-4 px-4 py-3 text-left transition-colors duration-(--duration-2) ease-out', here ? 'bg-accent-muted' : 'hover:bg-state-hover active:bg-state-pressed')}
                  >
                    <span aria-hidden className={cn('grid size-11 shrink-0 place-items-center rounded-pill transition-colors duration-(--duration-2) ease-out', here ? 'bg-accent text-on-accent' : 'bg-accent-muted text-accent-text')}>
                      {on ? <Pause size={ICON_SIZES.md} strokeWidth={ICON_STROKE} /> : <Play size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-body font-strong text-text">{t(`signal.${s}.name`)}</span>
                      <span className="text-label text-text-muted">{t(`signal.${s}.sounds`)}</span>
                      <SignalBars signal={SIGNALS[s]} span={SPAN} at={here && at > 0 ? at : undefined} className="mt-1 h-auto w-full" height={16} />
                      <span className="text-label text-text-muted expanded:hidden">{here ? <Figures text={t(`signal.${s}.note`)} /> : null}</span>
                    </span>
                  </button>
                )
              })}
            </ListGroup>
          </section>
        ))}
        <p className="max-w-[68ch] px-1 text-label text-text-muted">
          <Figures text={t('sounds.disclaimer')} />
        </p>
        <div className="expanded:hidden">
          <Button variant="tonal" leadingIcon={ScrollText} onClick={() => void navigate(rulePath(String(signal.rule)))}>
            {t('openRule', { rule: signal.rule })}
          </Button>
        </div>
      </div>
    </PageContainer>
  )
}
