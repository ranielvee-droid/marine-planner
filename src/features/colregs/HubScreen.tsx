import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Button, Card, Figures, HeroCard, ListGroup, ListItem, PageContainer, Readout } from '@/design/components'
import { type QuizAnswerLine, topicProgress } from '@/domain/colregs/quiz'
import { variantOf } from '@/domain/colregs/vessels'
import { EVEN_FIGURES, MASTERY_FILL } from '@/features/study/format'
import { LegendItem, MasteryBar } from '@/features/study/parts'
import { StudyFallback } from '@/features/study/StudyFallback'

import { ENCOUNTER_PATH, FOG_PATH, LIGHTS_PATH, RULES_PATH, SOUNDS_PATH, quizPath } from './model'
import { RULES, RULE_PARTS, type RulePart } from './rules/content'
import { ShipStage } from './scene/ShipStage'
import { EncounterTile, FogTile, LightsTile, SoundsTile } from './tiles'
import { useQuizData } from './useQuizData'

/** The COLREGs (`/study/colregs`): the picture quiz, the four things to try, and the Rules. */
export default function HubScreen() {
  const api = useQuizData()
  if (api.load.state !== 'ready' || !api.load.person) return <StudyFallback api={api} />
  return <Hub answers={api.load.answers} />
}

const TILES = [
  { id: 'encounter', to: ENCOUNTER_PATH, Picture: EncounterTile },
  { id: 'lights', to: LIGHTS_PATH, Picture: LightsTile },
  { id: 'fog', to: FOG_PATH, Picture: FogTile },
  { id: 'sounds', to: SOUNDS_PATH, Picture: SoundsTile },
] as const

/** The first and the last Rule of a Part. */
function endsOf(part: RulePart): { from: string; to: string } {
  const ids = RULES.filter((r) => r.part === part).flatMap((r) => r.id.split('-'))
  return { from: ids[0]!, to: ids[ids.length - 1]! }
}

function Hub({ answers }: { answers: readonly QuizAnswerLine[] }) {
  const { t } = useTranslation('colregs')
  const navigate = useNavigate()
  const topics = topicProgress(answers)
  const known = topics.reduce((n, p) => n + p.known, 0)
  const total = topics.reduce((n, p) => n + p.total, 0)
  const started = answers.length > 0
  const range = (part: RulePart): string => {
    const { from, to } = endsOf(part)
    if (part === 'annex') return t('hub.annexes', { from, to })
    return from === to ? t('rules.rule', { id: from }) : t('hub.range', { from, to })
  }
  return (
    <PageContainer variant="wide" className="items-start gap-5 medium:gap-6" data-testid="colregs">
      <HeroCard className="col-span-full" art={false} aria-labelledby="quiz-title" data-testid="colregs-hero">
        <div className="flex flex-col gap-4 medium:flex-row medium:items-center medium:gap-8">
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <div>
              <h2 id="quiz-title" className="text-headline font-strong">
                {t('quiz.title')}
              </h2>
              <p className="mt-1 max-w-[44ch] text-body text-on-hero-muted">{t('hub.quizBody')}</p>
            </div>
            {started ? <Readout value={known} label={<Figures text={t('hub.known', { total })} />} className={EVEN_FIGURES} data-testid="colregs-known" /> : null}
            <div>
              <Button variant="on-hero" onClick={() => void navigate(quizPath())} className="w-full medium:w-auto medium:min-w-40" data-testid="colregs-quiz">
                {t(started ? 'hub.next' : 'hub.start')}
              </Button>
            </div>
          </div>
          <div aria-hidden className="hidden h-52 overflow-hidden rounded-inner medium:block medium:w-[44%] expanded:h-56">
            <ShipStage variant={variantOf('tow', 'long')} aspect={-48} lit label="" className="size-full" />
          </div>
        </div>
      </HeroCard>

      <section aria-labelledby="colregs-try" className="col-span-full flex flex-col gap-3">
        <h2 id="colregs-try" className="px-1 text-title font-strong text-text">
          {t('hub.try')}
        </h2>
        <div className="grid grid-cols-2 gap-3 medium:gap-4 expanded:grid-cols-4">
          {TILES.map(({ id, to, Picture }) => (
            <Tile key={id} title={t(`hub.tile.${id}.title`)} text={t(`hub.tile.${id}.body`)} picture={<Picture />} onOpen={() => void navigate(to)} testId={`colregs-${id}`} />
          ))}
        </div>
      </section>

      <Card as="section" aria-labelledby="colregs-rules" padding="none" className="min-w-0">
        <h2 id="colregs-rules" className="px-5 pt-5 pb-2 text-title font-strong text-text">
          {t('rules.title')}
        </h2>
        <ListGroup variant="plain" inset={false} label={t('rules.title')}>
          {RULE_PARTS.map((part) => (
            <ListItem key={part} title={t(`rules.part.${part}`)} supporting={<Figures text={range(part)} />} chevron onSelect={() => void navigate(`${RULES_PATH}?part=${part}`)} data-testid={`colregs-part-${part}`} />
          ))}
        </ListGroup>
      </Card>

      <Card as="section" aria-labelledby="colregs-topics" padding="none" className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 pt-5 pb-2">
          <h2 id="colregs-topics" className="text-title font-strong text-text">
            {t('hub.topics')}
          </h2>
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            {(['known', 'learning', 'fresh'] as const).map((part) => (
              <LegendItem key={part} fill={MASTERY_FILL[part]} label={t(`hub.legend.${part}`)} />
            ))}
          </span>
        </div>
        <ListGroup variant="plain" inset={false} label={t('hub.topics')}>
          {topics.map((p) => (
            <ListItem
              key={p.topic}
              title={t(`quiz.topic.${p.topic}`)}
              supporting={
                <span className="flex flex-col gap-1.5 pt-1">
                  <MasteryBar known={p.known} learning={p.learning} fresh={p.fresh} />
                  <Figures text={t('quiz.known', { known: p.known, total: p.total })} />
                </span>
              }
              chevron
              onSelect={() => void navigate(quizPath(p.topic))}
              data-testid={`colregs-topic-${p.topic}`}
            />
          ))}
        </ListGroup>
      </Card>
      <p className="col-span-full max-w-[60ch] px-1 text-label text-text-muted">{t('rules.disclaimer')}</p>
    </PageContainer>
  )
}

function Tile({ title, text, picture, onOpen, testId }: { title: string; text: string; picture: ReactNode; onOpen: () => void; testId: string }) {
  return (
    <button type="button" data-press="sink" onClick={onOpen} className="flex cursor-pointer flex-col overflow-hidden rounded-card bg-surface text-left shadow-(--shadow-soft-raised-1) active:bg-state-pressed" data-testid={testId}>
      <span aria-hidden className="block aspect-3/2 w-full overflow-hidden">
        {picture}
      </span>
      <span className="flex flex-col gap-0.5 px-4 pt-3 pb-4">
        <span className="text-body-lg font-strong text-text">{title}</span>
        <span className="text-label text-pretty text-text-muted">{text}</span>
      </span>
    </button>
  )
}
