import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router'

import { useSettings } from '@/app/providers'
import { PanelLayout } from '@/app/shell/PanelLayout'
import { usePanelCapacity } from '@/app/shell/panels'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { Button, EmptyState, Figures, ListGroup, ListItem, PageContainer, PillGroup, SearchField, SelectField, toast } from '@/design/components'
import { CircleHelp, Plus } from '@/design/icons'
import { shipDateAt } from '@/domain/jobOrders'
import { STUDY_CATEGORIES, type StudyCategory, type StudyQuestion } from '@/domain/study'
import type { Ymd } from '@/domain/types'
import { useMinuteClock } from '@/features/home/useClock'

import { useStateText } from './format'
import { QUESTION_FILTERS, type QuestionFilter, type Selection, editPath, newQuestionPath, practicePath, questionPath, questionsPath, searchQuestions, selectQuestions, selectionFrom } from './model'
import { QuestionDetail } from './QuestionDetail'
import { QuestionForm } from './QuestionForm'
import { StudyFallback } from './StudyFallback'
import { type StudyApi, type StudyData, useStudyData } from './useStudyData'

/** Rows drawn at once; the rest follow on request, so a tablet never builds 300 rows for a glance. */
const PAGE = 50

/**
 * The question bank (`/study/questions`): every question with its answer, the officer's own among them. Phone: the
 * list, then a question behind Back. From 800 dp: the list beside the question.
 */
export default function QuestionsScreen() {
  const { settings } = useSettings()
  const today = shipDateAt(useMinuteClock(), settings.time.zoneOffsetMinutes)
  const api = useStudyData(today)
  if (api.load.state !== 'ready' || !api.load.data.person) return <StudyFallback api={api} />
  return <Bank api={api} data={api.load.data} today={today} />
}

function Bank({ api, data, today }: { api: StudyApi; data: StudyData; today: Ymd }) {
  const { t } = useTranslation('study')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { id } = useParams()
  const [params] = useSearchParams()
  const capacity = usePanelCapacity()
  const phone = capacity === 1
  const { questions, states } = data
  const { category, filter } = selectionFrom(params)
  const selection = useMemo<Selection>(() => ({ category, filter }), [category, filter])
  const [search, setSearch] = useState('')
  const [rows, setRows] = useState(PAGE)

  const chosen = useMemo(() => selectQuestions(questions, states, selection), [questions, states, selection])
  const list = useMemo(() => searchQuestions(chosen, search), [chosen, search])
  const mode = pathname.endsWith('/questions/new') ? 'new' : id && pathname.endsWith('/edit') ? 'edit' : id ? 'detail' : 'list'
  const asked = id ? (questions.find((q) => q.id === id) ?? null) : null
  const open = asked ?? (mode === 'list' && !phone ? (list[0] ?? null) : null)

  const go = useCallback((path: string, replace = false) => void navigate(path, { replace }), [navigate])
  const choose = (next: Partial<Selection>): void => {
    setRows(PAGE)
    go(questionsPath({ ...selection, ...next }), true)
  }
  // A question opened from the list goes back to it; one opened by its address goes to the list.
  const back = (): void => go(questionsPath(selection), true)

  const listPanel = (
    <PageContainer variant="dashboard" className="flex flex-col gap-4" data-testid="study-questions">
      <SelectField<StudyCategory | 'all'>
        label={t('questions.subject')}
        options={[{ value: 'all', label: t('questions.allSubjects') }, ...STUDY_CATEGORIES.map((c) => ({ value: c, label: t(`category.${c}`) }))]}
        value={category ?? 'all'}
        onChange={(value) => choose({ category: value === 'all' ? null : value })}
      />
      <PillGroup<QuestionFilter>
        label={t('questions.show')}
        options={QUESTION_FILTERS.map((value) => ({ value, label: t(`filter.${value}`) }))}
        value={filter}
        onChange={(value) => choose({ filter: value })}
        layout="scroll"
        testId="study-filter"
      />
      <SearchField label={t('questions.search')} placeholder={t('questions.search')} value={search} onChange={setSearch} resultCount={list.length} />
      <div className="flex flex-wrap gap-2">
        {filter !== 'hidden' && chosen.length > 0 ? (
          <Button variant={mode === 'new' || mode === 'edit' ? 'tonal' : 'primary'} onClick={() => go(practicePath(selection))} data-testid="study-practise-these">
            {t('questions.practise')}
          </Button>
        ) : null}
        <Button variant="secondary" leadingIcon={Plus} onClick={() => go(newQuestionPath(selection))} data-testid="study-add">
          {t('questions.add')}
        </Button>
      </div>
      {list.length === 0 ? (
        <EmptyState icon={CircleHelp} className="px-0 py-4" title={t(search.trim() ? 'empty.searchTitle' : `empty.${filter}Title`)} body={t(search.trim() ? 'empty.searchBody' : `empty.${filter}Body`)} />
      ) : (
        <>
          <p className="-mb-2 text-label text-text-muted" data-testid="study-count">
            <Figures text={t('questions.count', { count: list.length })} />
          </p>
          <ListGroup inset={false} label={t('questions.title')}>
            {list.slice(0, rows).map((q) => (
              <Row key={q.id} question={q} data={data} today={today} phone={phone} selected={!phone && open?.id === q.id && mode !== 'new'} onOpen={() => go(questionPath(q.id, selection), !phone && id !== undefined)} />
            ))}
          </ListGroup>
          {list.length > rows ? (
            <div>
              <Button variant="tonal" onClick={() => setRows((n) => n + PAGE)} data-testid="study-more-rows">
                {t('questions.more', { count: Math.min(PAGE, list.length - rows) })}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </PageContainer>
  )

  const detail =
    mode === 'new' || (mode === 'edit' && asked?.own) ? (
      <QuestionForm
        key={mode === 'new' ? 'new' : asked?.id}
        question={mode === 'new' ? null : asked}
        category={category ?? 'navigation'}
        onSave={api.save}
        onSaved={(saved) => go(questionPath(saved.id, selection), true)}
        onCancel={() => (asked ? go(questionPath(asked.id, selection), true) : phone ? void navigate(-1) : back())}
      />
    ) : open ? (
      <QuestionDetail
        key={open.id}
        question={open}
        state={states.get(open.id) ?? null}
        today={today}
        onEdit={() => go(editPath(open.id, selection))}
        onHide={async (hidden) => {
          try {
            await api.setHidden(open.id, hidden)
            void haptics.success()
          } catch (err) {
            reportError(err, { source: 'study.hide' })
            void haptics.error()
            toast({ message: t('saveFailed'), kind: 'error' })
          }
        }}
        onDelete={async () => {
          try {
            const deleted = await api.remove(open.id)
            void haptics.success()
            back()
            toast({
              message: t('detail.deleted'),
              kind: 'success',
              action: { label: t('undo'), onAction: () => void api.restore(deleted).catch((err: unknown) => reportError(err, { source: 'study.undoDelete' })) },
            })
          } catch (err) {
            reportError(err, { source: 'study.delete' })
            void haptics.error()
            toast({ message: t('saveFailed'), kind: 'error' })
          }
        }}
      />
    ) : id ? (
      <PageContainer>
        <EmptyState
          icon={CircleHelp}
          title={t('detail.missingTitle')}
          body={t('detail.missingBody')}
          action={
            <Button variant="tonal" onClick={back}>
              {t('detail.toList')}
            </Button>
          }
        />
      </PageContainer>
    ) : undefined

  return <PanelLayout list={listPanel} detail={detail} compactPanel={mode === 'list' ? 'list' : 'detail'} detailKey={mode === 'detail' || mode === 'list' ? (open?.id ?? null) : mode} focusDetailOnChange />
}

function Row({ question, data, today, phone, selected, onOpen }: { question: StudyQuestion; data: StudyData; today: Ymd; phone: boolean; selected: boolean; onOpen: () => void }) {
  const stateText = useStateText(today)
  return (
    <ListItem
      title={<span className="line-clamp-2 text-body font-body">{question.prompt}</span>}
      supporting={<Figures text={stateText(data.states.get(question.id))} />}
      chevron={phone}
      selected={selected}
      onSelect={onOpen}
      data-testid="study-question-row"
      data-id={question.id}
    />
  )
}
