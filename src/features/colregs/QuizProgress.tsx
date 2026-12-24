import { useTranslation } from 'react-i18next'

import { Figures } from '@/design/components'
import { type QuizAnswerLine, type QuizTopic, QUIZ_TOPICS, topicProgress } from '@/domain/colregs/quiz'
import { MasteryBar } from '@/features/study/parts'

/** How much of each topic of the picture quiz is known. */
export function QuizProgress({ answers, topics = QUIZ_TOPICS }: { answers: readonly QuizAnswerLine[]; topics?: readonly QuizTopic[] }) {
  const { t } = useTranslation('colregs')
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0" data-testid="quiz-progress">
      {topicProgress(answers)
        .filter((p) => topics.includes(p.topic))
        .map((p) => (
          <li key={p.topic} className="flex flex-col gap-1.5">
            <span className="flex items-baseline justify-between gap-3">
              <span className="text-body text-text">{t(`quiz.topic.${p.topic}`)}</span>
              <span className="text-label text-text-muted">
                <Figures text={t('quiz.known', { known: p.known, total: p.total })} />
              </span>
            </span>
            <MasteryBar known={p.known} learning={p.learning} fresh={p.fresh} />
          </li>
        ))}
    </ul>
  )
}
