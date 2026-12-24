import { animate } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/design/components'
import { cn } from '@/design/cn'
import { Play, RotateCcw } from '@/design/icons'
import { useReducedMotion } from '@/design/motion'
import { type Meeting, fogSector, runEncounter, runFog, shipsOf } from '@/domain/colregs/encounter'
import type { QuizQuestion } from '@/domain/colregs/quiz'
import { SIGNALS, type SignalId, WHISTLES, signalSeconds } from '@/domain/colregs/signals'
import { norm180, variantOf } from '@/domain/colregs/vessels'

import { playSignal } from './audio'
import { ArcPlan } from './scene/ArcPlan'
import { eventSignal, miles } from './encounterWords'
import { useSceneWords } from './lightWords'
import { RadarScope } from './scene/RadarScope'
import { SeaChart } from './scene/SeaChart'
import { ShipStage } from './scene/ShipStage'
import { SignalBars } from './scene/SignalBars'
import { SoundStage } from './scene/SoundStage'
import { usePlayer } from './scene/usePlayer'
import { useTurn } from './scene/useTurn'

const STAGE = 'h-[clamp(190px,32dvh,420px)] expanded:h-[clamp(200px,calc(100dvh-210px),560px)] [@media(max-height:499px)]:h-[clamp(170px,calc(100dvh-180px),240px)]'

/** The picture of a question. Once it is answered it comes to life and shows why. */
export function QuizPicture({ question, answered }: { question: QuizQuestion; answered: boolean }) {
  switch (question.topic) {
    case 'lights':
    case 'shapes':
    case 'heading':
      return <ShipPicture question={question} answered={answered} />
    case 'giveWay':
      return <MeetingPicture meeting={question.meeting} answered={answered} />
    case 'sounds':
      return <SignalPicture id={question.signal} answered={answered} />
    case 'fog':
      return <FogPicture meeting={question.meeting} answered={answered} />
  }
}

/** How far she swings when the answer is out, and how long that takes. */
const SWING = { degrees: 26, seconds: 1.8 }

/**
 * By night the outline of the ship appears with the answer. She then swings out and back once, which shows her lights or
 * shapes from another side and that she can be turned by hand.
 */
function ShipPicture({ question, answered }: { question: Extract<QuizQuestion, { topic: 'lights' | 'shapes' | 'heading' }>; answered: boolean }) {
  const { t } = useTranslation('colregs')
  const words = useSceneWords()
  const reduced = useReducedMotion() === true
  const [turned, setTurned] = useState(0)
  const [swing, setSwing] = useState(0)
  const swinging = useRef<{ stop: () => void } | null>(null)
  const variant = variantOf(question.vessel, question.variant)
  const lit = question.topic !== 'shapes'
  const aspect = norm180(question.aspect + turned + swing)
  const turn = useTurn(
    useCallback((degrees: number) => {
      swinging.current?.stop()
      setTurned((a) => a + degrees)
    }, []),
  )
  // Where the ship was seen from is itself the answer to "from which side", so there she keeps still.
  const swings = answered && !reduced && question.topic !== 'heading'
  useEffect(() => {
    if (!swings) return
    const run = animate(0, Math.PI, { duration: SWING.seconds, delay: 0.35, ease: 'easeInOut', onUpdate: (v) => setSwing(SWING.degrees * Math.sin(v)) })
    swinging.current = run
    return () => run.stop()
  }, [swings])
  return (
    <div className={cn('relative overflow-hidden touch-pan-y select-none', STAGE, answered && 'cursor-grab active:cursor-grabbing')} {...(answered ? turn : {})} data-testid="quiz-picture">
      <ShipStage variant={variant} aspect={aspect} lit={lit} outline={answered} label={answered ? words(variant, aspect, lit) : t(lit ? 'quiz.sceneLights' : 'quiz.sceneShapes')} />
      {question.topic === 'heading' && answered ? (
        <div className={cn('pic-in absolute bottom-3 w-28 expanded:w-40 [@media(max-height:499px)]:w-24', question.aspect < 0 ? 'right-3' : 'left-3')}>
          <ArcPlan hull={variant.hull} lights={variant.lights} aspect={aspect} label={t('lights.planTitle')} degrees={false} />
        </div>
      ) : null}
    </div>
  )
}

/** The meeting from above; with the answer it is played as the Rules say. */
function MeetingPicture({ meeting, answered }: { meeting: Meeting; answered: boolean }) {
  const { t } = useTranslation('colregs')
  const run = useMemo(() => {
    const { own, other } = shipsOf(meeting)
    return runEncounter(own, other, 'rules')
  }, [meeting])
  const rate = run.end / 8
  const player = usePlayer({ end: run.end, rate, step: 1 })
  const { play } = player
  useEffect(() => {
    if (answered) play()
  }, [answered, play])
  return (
    <SeaChart
      run={run}
      at={player.at}
      rate={rate}
      label={t('encounter.chart')}
      names={{ own: t('encounter.you'), other: t('encounter.her') }}
      closest={miles(t, run.closest.range)}
      scaleLabel={t('unit.mile')}
      blasts={run.events.flatMap((e) => (eventSignal(e) && e.who ? [{ at: e.at, who: e.who }] : []))}
      className={STAGE}
    >
      {player.ended ? <Again onClick={play} label={t('player.again')} /> : null}
    </SeaChart>
  )
}

/** The signal as bars to play; with the answer the ship that gives it. */
function SignalPicture({ id, answered }: { id: SignalId; answered: boolean }) {
  const { t } = useTranslation('colregs')
  const signal = SIGNALS[id]
  const { at, playing, play, seek } = usePlayer({ end: signalSeconds(signal) + 1.2, rate: 1, step: 0.5 })
  const [silence, setSilence] = useState<(() => void) | null>(null)
  useEffect(() => () => silence?.(), [silence])
  const sound = (): void => {
    seek(0)
    play()
    setSilence(() => playSignal(signal, WHISTLES[1].hertz))
  }
  // The ship appears and gives the signal once more, without a sound that nobody asked for.
  useEffect(() => {
    if (!answered) return
    seek(0)
    play()
  }, [answered, play, seek])
  return (
    <div className={cn('relative overflow-hidden', STAGE, !answered && 'bg-accent-muted')}>
      {answered ? <SoundStage id={id} at={at} playing={playing} label={t(`signal.${id}.name`)} /> : null}
      <div className={cn('absolute inset-x-6 flex flex-col items-center gap-6', answered ? 'bottom-4' : 'inset-y-0 justify-center')}>
        {answered ? null : <SignalBars signal={signal} at={at > 0 ? at : undefined} centred className="h-12 w-full max-w-md" />}
        <Button variant="secondary" leadingIcon={answered ? RotateCcw : Play} onClick={sound} data-testid="quiz-sound">
          {t(answered ? 'player.again' : 'quiz.soundPlay')}
        </Button>
      </div>
    </div>
  )
}

/** A radar contact; with the answer the two parts of the Rule and the turn to avoid. */
function FogPicture({ meeting, answered }: { meeting: Meeting; answered: boolean }) {
  const { t } = useTranslation('colregs')
  const run = useMemo(() => {
    const { own, other } = shipsOf(meeting)
    return runFog(own, other, 'rules')
  }, [meeting])
  return (
    <div className={cn('flex justify-center bg-night', STAGE)}>
      <RadarScope
        run={run}
        at={0}
        rate={1}
        playing={false}
        answer={answered}
        label={t('fog.scope')}
        words={{ avoid: t(`fog.avoid.${fogSector(meeting.bearing)}`), forward: t('fog.forward'), abaft: t('fog.abaft'), handle: t('fog.handle') }}
        className="h-full w-auto"
      />
    </div>
  )
}

function Again({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <Button variant="secondary" leadingIcon={RotateCcw} onClick={onClick} className="absolute right-3 bottom-3">
      {label}
    </Button>
  )
}
