import { useTranslation } from 'react-i18next'

import { cn } from '@/design/cn'
import { Bookmark, ICON_STROKE } from '@/design/icons'
import { type StudyQuestion, STUDY_CATEGORIES } from '@/domain/study'
import type { ExamItem } from '@/domain/studyExam'

/** One question of the paper as asked: `index` is its place in the stored paper. */
export interface PaperLine {
  item: ExamItem
  index: number
  question: StudyQuestion
}

export interface ExamMapProps {
  paper: readonly PaperLine[]
  /** Place in `paper` of the question on the screen. */
  at: number
  onGo: (at: number) => void
}

const ANSWERED = 'border-transparent bg-accent-muted font-strong text-accent-text'
const OPEN = 'border-outline bg-surface-raised text-text'

/** All questions as numbers, subject by subject: which are answered, which are marked, and which one is open. */
export function ExamMap({ paper, at, onGo }: ExamMapProps) {
  const { t } = useTranslation('study')
  const numbered = paper.map((line, n) => ({ ...line, n }))
  return (
    <div className="@container flex flex-col gap-4" data-testid="exam-map">
      <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-label text-text-muted" aria-hidden>
        <li className="flex items-center gap-1.5">
          <span className={cn('size-4 rounded-[4px] border', ANSWERED)} />
          {t('exam.answered')}
        </li>
        <li className="flex items-center gap-1.5">
          <span className={cn('size-4 rounded-[4px] border', OPEN)} />
          {t('exam.open')}
        </li>
        <li className="flex items-center gap-1.5">
          <Bookmark size={16} strokeWidth={ICON_STROKE} className="fill-accent text-accent" />
          {t('exam.marked')}
        </li>
      </ul>
      {STUDY_CATEGORIES.map((category) => {
        const lines = numbered.filter((line) => line.item.category === category)
        if (lines.length === 0) return null
        return (
          <section key={category} aria-label={t(`category.${category}`)}>
            <h3 className="mb-2 text-label font-strong text-text-muted">{t(`category.${category}`)}</h3>
            {/* Five numbers of 48 dp need 260. */}
            <div className="grid grid-cols-4 gap-x-[5px] gap-y-2 @min-[260px]:grid-cols-5 @min-[280px]:gap-x-2">
              {lines.map(({ item, n }) => (
                <button
                  key={item.questionId}
                  type="button"
                  aria-current={n === at ? 'step' : undefined}
                  aria-label={[t('exam.number', { n: n + 1 }), t(item.picked === null ? 'exam.open' : 'exam.answered'), item.marked ? t('exam.marked') : null].filter(Boolean).join(', ')}
                  onClick={() => onGo(n)}
                  data-state={item.picked === null ? 'open' : 'answered'}
                  data-marked={item.marked || undefined}
                  className={cn(
                    'numerals relative flex h-12 min-w-12 cursor-pointer items-center justify-center rounded-inner border text-body transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed',
                    item.picked === null ? OPEN : ANSWERED,
                    n === at && 'outline-3 outline-offset-1 outline-accent',
                  )}
                >
                  {n + 1}
                  {item.marked ? <Bookmark aria-hidden size={16} strokeWidth={ICON_STROKE} className="absolute top-0.5 right-0.5 fill-accent text-accent" /> : null}
                </button>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
