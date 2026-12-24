import { useTranslation } from 'react-i18next'

import { Button, Card, Figures, PageContainer } from '@/design/components'
import { cn } from '@/design/cn'
import { CircleCheck, Eye, EyeOff, ICON_SIZES, ICON_STROKE, Pencil } from '@/design/icons'
import { type StudyQuestion, type StudyState, choicesOf } from '@/domain/study'
import type { Ymd } from '@/domain/types'

import { useStateText } from './format'
import { QuestionFigure } from './parts'

export interface QuestionDetailProps {
  question: StudyQuestion
  state: StudyState | null
  today: Ymd
  onEdit: () => void
  onHide: (hidden: boolean) => void
  onDelete: () => void
}

/** One question to read: its choices with the right one marked, why, and how it has gone so far. */
export function QuestionDetail({ question, state, today, onEdit, onHide, onDelete }: QuestionDetailProps) {
  const { t } = useTranslation('study')
  const stateText = useStateText(today)
  const hidden = state?.hidden === true
  return (
    <PageContainer variant="form" className="flex flex-col gap-4" data-testid="study-detail" data-question={question.id}>
      <Card as="section" aria-labelledby="study-detail-title" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-label text-text-muted">{t(`category.${question.category}`)}</p>
          <h2 id="study-detail-title" data-detail-heading tabIndex={-1} className="max-w-[48ch] text-title font-strong text-pretty text-text outline-none">
            {question.prompt}
          </h2>
        </div>
        {question.figure ? <QuestionFigure figure={question.figure} className="max-w-sm" /> : null}
        <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label={t('detail.choices')}>
          {choicesOf(question, 0).map((choice) => {
            const right = choice === question.answer
            return (
              <li key={choice} className={cn('flex min-h-12 items-center gap-3 rounded-inner px-4 py-2 text-body', right ? 'bg-status-ok-bg font-strong text-text' : 'bg-surface-inset text-text-muted')}>
                <span className="min-w-0 flex-1 whitespace-pre-line [&_.numerals]:[font-weight:inherit]">
                  <Figures text={choice} />
                </span>
                {right ? (
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-label font-strong text-status-ok-fg">
                    <CircleCheck aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} />
                    {t('session.rightAnswer')}
                  </span>
                ) : null}
              </li>
            )
          })}
        </ul>
        {question.explanation ? (
          <p className="max-w-[64ch] text-body whitespace-pre-line text-text">
            <Figures text={question.explanation} />
          </p>
        ) : null}
        {question.reference ? <p className="text-label text-text-muted">{question.reference}</p> : null}
      </Card>
      <Card as="section" aria-labelledby="study-progress-title" className="flex flex-col gap-3">
        <div>
          <h2 id="study-progress-title" className="text-title font-strong text-text">
            {t('detail.progress')}
          </h2>
          <p className="mt-1 text-body text-text" data-testid="study-detail-state">
            <Figures text={stateText(state)} />
          </p>
          {state && state.asked > 0 ? (
            <p className="text-body text-text-muted">
              <Figures text={t('detail.score', { count: state.asked, right: state.right })} />
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-3">
          {question.own ? (
            <Button variant="secondary" leadingIcon={Pencil} onClick={onEdit} data-testid="study-edit">
              {t('detail.edit')}
            </Button>
          ) : null}
          <Button variant="secondary" leadingIcon={hidden ? Eye : EyeOff} onClick={() => onHide(!hidden)} data-testid="study-hide">
            {t(hidden ? 'detail.show' : 'detail.hide')}
          </Button>
          {question.own ? (
            <Button variant="danger-ghost" onClick={onDelete} className="ml-auto" data-testid="study-delete">
              {t('detail.delete')}
            </Button>
          ) : null}
        </div>
      </Card>
    </PageContainer>
  )
}
