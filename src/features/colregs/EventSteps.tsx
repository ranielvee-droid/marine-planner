import { useTranslation } from 'react-i18next'

import { cn } from '@/design/cn'
import { Figures } from '@/design/components'
import type { Run } from '@/domain/colregs/encounter'
import { EVEN_FIGURES } from '@/features/study/format'

import { currentEvent, eventText } from './encounterWords'

export interface EventStepsProps {
  run: Run
  at: number
  onSeek: (at: number) => void
  fog?: boolean
}


/** What happens, step by step. The step on the screen is marked; a tap goes to the moment of a step. */
export function EventSteps({ run, at, onSeek, fog = false }: EventStepsProps) {
  const { t } = useTranslation('colregs')
  const last = currentEvent(run, at)
  // Two steps of the same minute belong together.
  const current = run.events[last]?.at
  return (
    <ol className="m-0 flex list-none flex-col p-0" data-testid="encounter-steps">
      {run.events.map((event, i) => (
        <li key={`${event.kind} ${event.at} ${event.who ?? ''}`}>
          <button
            type="button"
            aria-current={event.at === current ? 'step' : undefined}
            onClick={() => onSeek(event.at)}
            data-press="sink"
            className={cn(
              '-mx-3 grid min-h-12 w-[calc(100%+24px)] cursor-pointer grid-cols-[3.25rem_minmax(0,1fr)] items-baseline gap-2 rounded-inner px-3 py-2.5 text-left transition-colors duration-(--duration-2) ease-out',
              event.at === current ? 'bg-accent-muted text-text' : i < last ? 'text-text' : 'text-text-muted',
              event.at !== current && 'hover:bg-state-hover active:bg-state-pressed',
            )}
          >
            <span className="numerals text-label text-text-muted">{t('unit.minutes', { count: Math.round(event.at) })}</span>
            <span className={cn('text-body', event.at === current && `font-strong ${EVEN_FIGURES}`)}>
              <Figures text={eventText(t, event, run, fog)} />
            </span>
          </button>
        </li>
      ))}
    </ol>
  )
}
