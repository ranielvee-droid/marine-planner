import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router'

import { useDb } from '@/app/providers'
import { DetailTitle } from '@/app/shell/pageTitle'
import { completeChecklistRecordWithPhotos, getDefaultAttachmentStore, isAttachmentError, prepareScan } from '@/data/attachments'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { clearChecklistDraft, getChecklistTemplateWithItems, getFirstPerson, loadChecklistDraft, saveChecklistDraft } from '@/data/repositories'
import {
  AutosaveIndicator,
  Button,
  DateField,
  InlineNotice,
  ListGroup,
  PageContainer,
  ProgressBar,
  Segmented,
  Skeleton,
  TextField,
  toast,
  type AutosaveStatus,
} from '@/design/components'
import { cn } from '@/design/cn'
import { Camera, CircleCheck, RotateCcw, Save, Trash2 } from '@/design/icons'
import { useRichMotion } from '@/design/motionTier'
import { useShake } from '@/design/motionHooks'
import { CHECKLIST_VERIFY_NOTE_KEY } from '@/domain/checklistTemplates'
import { type ChecklistAnswer, type ChecklistDraft, allOkAnswers, answersToRecordItems, blankAnswers, checklistProgress, groupBySection, setAnswer } from '@/domain/checklistRun'
import type { ChecklistResult, ChecklistTemplate, ChecklistTemplateItem } from '@/domain/types'
import { CaptureCancelled, captureScan } from '@/features/certificates/capture'

import { alignAnswers, missingAnswers } from './model'
import { NotesField } from './NotesField'
import { checklistHref, checklistRecordHref } from './paths'
import { shipTimeNow, useShipClock } from './useShipContext'

/** A photo taken for a defect line, kept in memory until the record is saved. */
interface LinePhoto {
  bytes: Uint8Array
  fileName: string
  mime: string
  url: string
}

type Loaded = { template: ChecklistTemplate; lines: ChecklistTemplateItem[]; draft: ChecklistDraft | null; personName: string }

const DRAFT_DELAY_MS = 400
/** Rich tier: how long the button shows "Saved" with its check before the record opens (peak-end, E20). */
const SUCCESS_HOLD_MS = 900

/** /ship/checklists/:templateId/run: loads the checklist, its unsaved run and the person's name. */
export default function RunScreen() {
  const { templateId = '' } = useParams()
  const { t } = useTranslation('ship-checks')
  const db = useDb()
  const navigate = useNavigate()
  const [load, setLoad] = useState<{ state: 'loading' } | { state: 'missing' } | { state: 'error' } | ({ state: 'ready' } & Loaded)>({ state: 'loading' })
  const [version, setVersion] = useState(0)
  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const [found, draft, person] = await Promise.all([getChecklistTemplateWithItems(db, templateId), loadChecklistDraft(db, templateId), getFirstPerson(db)])
        if (!alive) return
        if (!found) setLoad({ state: 'missing' })
        else setLoad({ state: 'ready', template: found.template, lines: found.items, draft, personName: person?.fullName ?? '' })
      } catch (err) {
        reportError(err, { source: 'checklists.run.load' })
        if (alive) setLoad({ state: 'error' })
      }
    })()
    return () => {
      alive = false
    }
  }, [db, templateId, version])

  if (load.state === 'loading') {
    return (
      <PageContainer className="flex flex-col gap-4" aria-hidden data-testid="checklist-run-loading">
        <Skeleton width="50%" height={32} />
        <Skeleton height={56} />
        <Skeleton height={320} />
      </PageContainer>
    )
  }
  if (load.state !== 'ready') {
    return (
      <PageContainer className="flex flex-col gap-3" data-testid="checklist-run-missing">
        <InlineNotice
          kind={load.state === 'error' ? 'error' : 'info'}
          action={
            load.state === 'error' ? (
              <Button variant="ghost" leadingIcon={RotateCcw} onClick={() => setVersion((v) => v + 1)}>
                {t('screen.retry')}
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => void navigate('/ship/checklists', { replace: true })}>
                {t('screen.backToList')}
              </Button>
            )
          }
        >
          {load.state === 'error' ? t('screen.loadError') : t('screen.notFound')}
        </InlineNotice>
      </PageContainer>
    )
  }
  return <RunForm key={`${load.template.id}-${version}`} {...load} onRestart={() => setVersion((v) => v + 1)} />
}

interface RunFormProps extends Loaded {
  onRestart: () => void
}

/**
 * Running a checklist. Lines are grouped under their sections (Miller, F16), each answered OK, Defect or
 * N/A; a defect asks what is wrong and can take a photo. "Mark all OK" fills every unanswered line in one
 * tap (Parkinson, E15), the bar counts "7 of 12 checked" (goal gradient, E10), and the run is kept as a
 * draft while it is filled in, so it can be resumed after a reload (Zeigarnik, E4). Saving writes the
 * record and opens one defect per Defect line; the button shows "Saved" with its check, then the record
 * opens (peak-end, E20). Tablets list the sections beside the lines.
 */
function RunForm({ template, lines, draft, personName, onRestart }: RunFormProps) {
  const { t } = useTranslation('ship-checks')
  const { t: tAll } = useTranslation()
  const db = useDb()
  const navigate = useNavigate()
  const rich = useRichMotion()
  const { today, zoneOffsetMinutes } = useShipClock()
  const [searchParams] = useSearchParams()
  // `?sample=1` (screenshots only): a run part-way through, the first lines answered OK. Not kept as a draft.
  const sample = searchParams.get('sample') === '1'
  const [answers, setAnswers] = useState<ChecklistAnswer[]>(() =>
    draft ? alignAnswers(lines, draft.answers) : sample ? blankAnswers(lines).map((a, i) => (i < Math.ceil(lines.length * 0.6) ? { ...a, result: 'ok' as const } : a)) : blankAnswers(lines),
  )
  const [performedDate, setPerformedDate] = useState<string>(draft?.performedDate ?? today)
  const [performedBy, setPerformedBy] = useState<string>(draft?.performedBy ?? personName)
  const [notes, setNotes] = useState<string>(draft?.notes ?? '')
  const [startedAt] = useState<string>(() => draft?.startedAt ?? new Date().toISOString())
  const [photos, setPhotos] = useState<Record<number, LinePhoto>>({})
  const [photoBusy, setPhotoBusy] = useState<number | null>(null)
  const [showErrors, setShowErrors] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [draftStatus, setDraftStatus] = useState<AutosaveStatus>('idle')
  const [dirty, setDirty] = useState(false)
  const finished = useRef(false)
  const { ref: summaryRef, shake: shakeSummary } = useShake<HTMLDivElement>()

  const progress = checklistProgress(answers)
  const sections = useMemo(() => groupBySection(answers), [answers])
  const missing = missingAnswers(answers)
  const byError = showErrors && !performedBy.trim() ? t('run.byRequired') : undefined

  // ---- draft: kept 400 ms after the last change, on leaving the screen and when the app goes to the background
  const draftRef = useRef<ChecklistDraft | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const writeDraft = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const value = draftRef.current
    if (!value || finished.current) return
    setDraftStatus('saving')
    try {
      await saveChecklistDraft(db, value)
      if (!finished.current) setDraftStatus('saved')
    } catch (err) {
      reportError(err, { source: 'checklists.draft' })
      setDraftStatus('error')
    }
  }, [db])
  useEffect(() => {
    if (!dirty || finished.current) return
    draftRef.current = { templateId: template.id, performedDate, performedTime: null, performedBy, notes: notes.trim() ? notes : null, answers, startedAt }
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void writeDraft(), DRAFT_DELAY_MS)
  }, [dirty, answers, performedDate, performedBy, notes, startedAt, template.id, writeDraft])
  useEffect(() => {
    const onHide = (): void => {
      if (document.visibilityState === 'hidden' && timer.current) void writeDraft()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onHide)
      if (timer.current) void writeDraft()
    }
  }, [writeDraft])

  // Object URLs of the photos are revoked when the screen closes.
  const photosRef = useRef(photos)
  useEffect(() => {
    photosRef.current = photos
  }, [photos])
  useEffect(
    () => () => {
      for (const photo of Object.values(photosRef.current)) URL.revokeObjectURL(photo.url)
    },
    [],
  )

  const change = useCallback((fn: (prev: ChecklistAnswer[]) => ChecklistAnswer[]) => {
    setAnswers(fn)
    setDirty(true)
  }, [])
  const answer = useCallback((index: number, result: ChecklistResult) => change((prev) => setAnswer(prev, index, { result })), [change])
  const note = useCallback((index: number, text: string) => change((prev) => setAnswer(prev, index, { note: text })), [change])
  const markAllOk = (): void => {
    change((prev) => allOkAnswers(lines, prev))
    void haptics.selection()
  }

  const addPhoto = useCallback(
    async (index: number) => {
      let captured
      try {
        captured = await captureScan('camera')
      } catch (err) {
        if (err instanceof CaptureCancelled) return
        reportError(err, { source: 'checklists.photo' })
        toast({ message: t('run.photoFailed'), kind: 'error' })
        return
      }
      setPhotoBusy(index)
      try {
        const prepared = await prepareScan(captured)
        if (!prepared.mime.startsWith('image/')) throw new Error('not an image')
        const url = URL.createObjectURL(new Blob([new Uint8Array(prepared.bytes)], { type: prepared.mime }))
        setPhotos((prev) => {
          const old = prev[index]
          if (old) URL.revokeObjectURL(old.url)
          return { ...prev, [index]: { bytes: prepared.bytes, fileName: prepared.fileName, mime: prepared.mime, url } }
        })
      } catch (err) {
        if (!isAttachmentError(err)) reportError(err, { source: 'checklists.photoPrepare' })
        void haptics.error()
        toast({ message: t('run.photoFailed'), kind: 'error' })
      } finally {
        setPhotoBusy(null)
      }
    },
    [t],
  )
  const removePhoto = useCallback((index: number) => {
    setPhotos((prev) => {
      const old = prev[index]
      if (old) URL.revokeObjectURL(old.url)
      const next = { ...prev }
      delete next[index]
      return next
    })
  }, [])

  const restart = async (): Promise<void> => {
    finished.current = true
    if (timer.current) clearTimeout(timer.current)
    try {
      await clearChecklistDraft(db, template.id)
    } catch (err) {
      reportError(err, { source: 'checklists.draftClear' })
    }
    onRestart()
  }

  const scrollToLine = (index: number): void => {
    const el = document.querySelector<HTMLElement>(`[data-line-index="${index}"]`)
    el?.scrollIntoView?.({ block: 'center' })
    el?.querySelector<HTMLElement>('[role="radio"], textarea, input')?.focus({ preventScroll: true })
  }

  const save = async (): Promise<void> => {
    if (saving || saved) return
    const problems = missingAnswers(answers)
    if (problems.unanswered.length > 0 || problems.defectsWithoutNote.length > 0 || !performedBy.trim()) {
      setShowErrors(true)
      void haptics.error()
      shakeSummary()
      const first = [...problems.unanswered, ...problems.defectsWithoutNote].sort((a, b) => a - b)[0]
      if (first !== undefined) scrollToLine(first)
      return
    }
    setSaving(true)
    try {
      const items = answersToRecordItems(answers)
      const photoList = Object.entries(photos)
        .filter(([index]) => answers[Number(index)]?.result === 'defect')
        .map(([index, photo]) => ({ index: Number(index), bytes: photo.bytes, fileName: photo.fileName, mime: photo.mime }))
      const result = await completeChecklistRecordWithPhotos(
        db,
        getDefaultAttachmentStore(),
        {
          templateId: template.id,
          performedDate,
          performedTime: performedDate === today ? shipTimeNow(zoneOffsetMinutes) : null,
          zoneOffsetMinutes,
          performedBy: performedBy.trim(),
          notes: notes.trim() ? notes.trim() : null,
          items,
        },
        photoList,
      )
      finished.current = true
      if (timer.current) clearTimeout(timer.current)
      void haptics.success()
      setSaved(true)
      toast({ message: result.defects.length > 0 ? t('run.savedWithDefects', { count: result.defects.length }) : t('run.saved'), kind: 'success' })
      const open = (): void => void navigate(checklistRecordHref(result.record.id), { replace: true })
      if (rich) setTimeout(open, SUCCESS_HOLD_MS)
      else open()
    } catch (err) {
      reportError(err, { source: 'checklists.save' })
      void haptics.error()
      toast({ message: t('run.saveFailed'), kind: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const sectionTitle = (section: string | null): string => section ?? t('run.otherLines')
  const sectionId = (index: number): string => `run-section-${index}`
  const problemCount = missing.unanswered.length + missing.defectsWithoutNote.length

  return (
    <PageContainer variant="dashboard" className="flex max-w-6xl flex-col gap-4" data-testid="checklist-run" data-template-id={template.id}>
      <DetailTitle>{template.title}</DetailTitle>

      {draft ? (
        <InlineNotice
          kind="info"
          data-testid="run-resumed"
          action={
            <Button variant="ghost" leadingIcon={Trash2} onClick={() => void restart()} data-testid="run-restart">
              {t('run.startAgain')}
            </Button>
          }
        >
          {tAll('shipregister:checklists.draftSaved')}
        </InlineNotice>
      ) : null}

      {/* The progress stays in view while the lines scroll under it. */}
      <div className="sticky top-0 z-10 [@media(max-height:499px)]:static -mx-4 flex flex-col gap-3 border-b border-divider bg-bg px-4 py-3 medium:-mx-6 medium:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <ProgressBar
            className="min-w-56 flex-1"
            value={progress.done}
            max={Math.max(1, progress.total)}
            label={t('run.progressLabel')}
            valueText={tAll('shipregister:checklists.progress', { done: progress.done, total: progress.total })}
            data-testid="run-progress"
          />
          <div className="flex items-center gap-3">
            <AutosaveIndicator status={draftStatus} onRetry={() => void writeDraft()} />
            <Button variant="secondary" leadingIcon={CircleCheck} onClick={markAllOk} data-testid="run-all-ok">
              {t('run.markAllOk')}
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 medium:grid-cols-[minmax(13rem,18rem)_minmax(0,1fr)]">
        <nav aria-label={t('run.sectionsLabel')} className="hidden medium:block" data-testid="run-sections-nav">
          <ul className="sticky top-24 m-0 flex list-none flex-col gap-1 p-0">
            {sections.map((section, index) => {
              const p = checklistProgress(section.lines.map((l) => l.line))
              return (
                <li key={sectionId(index)}>
                  <a
                    href={`#${sectionId(index)}`}
                    onClick={(event) => {
                      event.preventDefault()
                      document.getElementById(sectionId(index))?.scrollIntoView?.({ block: 'start' })
                      document.getElementById(`${sectionId(index)}-title`)?.focus({ preventScroll: true })
                    }}
                    className="flex min-h-12 items-center justify-between gap-3 rounded-button px-3 py-2 text-body text-text transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed"
                  >
                    <span className="min-w-0">{sectionTitle(section.section)}</span>
                    <span className={cn('numerals shrink-0 text-label', p.complete ? 'text-text-muted' : 'text-text')}>{t('run.sectionCount', { done: p.done, total: p.total })}</span>
                  </a>
                </li>
              )
            })}
          </ul>
        </nav>

        <div className="flex min-w-0 flex-col gap-6">
          {sections.map((section, sIndex) => (
            <section key={sectionId(sIndex)} id={sectionId(sIndex)} aria-labelledby={`${sectionId(sIndex)}-title`} className="flex scroll-mt-28 flex-col gap-2" data-testid="run-section">
              <h3 id={`${sectionId(sIndex)}-title`} tabIndex={-1} className="text-title font-strong text-text outline-none">
                {sectionTitle(section.section)}
              </h3>
              <ListGroup label={sectionTitle(section.section)} inset={false}>
                {section.lines.map(({ index, line }) => (
                  <RunLine
                    key={line.templateItemId ?? index}
                    index={index}
                    answer={line}
                    showErrors={showErrors}
                    photo={photos[index]}
                    photoBusy={photoBusy === index}
                    onAnswer={answer}
                    onNote={note}
                    onAddPhoto={addPhoto}
                    onRemovePhoto={removePhoto}
                  />
                ))}
              </ListGroup>
            </section>
          ))}

          <section aria-labelledby="run-details-title" className="flex flex-col gap-4">
            <h3 id="run-details-title" className="text-title font-strong text-text">
              {t('run.detailsTitle')}
            </h3>
            <div className="grid grid-cols-1 gap-4 expanded:grid-cols-2">
              <DateField
                label={t('run.date')}
                hint={t('run.dateHint')}
                value={performedDate}
                required
                max={today}
                today={today}
                quick={['today', 'yesterday']}
                onChange={(next) => {
                  if (next) {
                    setPerformedDate(next)
                    setDirty(true)
                  }
                }}
              />
              <TextField
                label={t('run.by')}
                hint={t('run.byHint')}
                value={performedBy}
                required
                autoComplete="name"
                error={byError}
                onChange={(event) => {
                  setPerformedBy(event.target.value)
                  setDirty(true)
                }}
                data-testid="run-by"
              />
            </div>
            <NotesField
              label={t('run.notes')}
              hint={t('run.notesHint')}
              value={notes}
              onChange={(value) => {
                setNotes(value)
                setDirty(true)
              }}
              data-testid="run-notes"
            />
          </section>

          {template.presetKey ? (
            <InlineNotice kind="caution" compact>
              {tAll(CHECKLIST_VERIFY_NOTE_KEY)}
            </InlineNotice>
          ) : null}

          <div ref={summaryRef} className="flex flex-col gap-3 border-t border-divider pt-4">
            {showErrors && problemCount > 0 ? (
              <InlineNotice kind="error" data-testid="run-errors">
                {[
                  missing.unanswered.length > 0 ? t('run.unanswered', { count: missing.unanswered.length }) : null,
                  missing.defectsWithoutNote.length > 0 ? t('run.defectNotes', { count: missing.defectsWithoutNote.length }) : null,
                ]
                  .filter(Boolean)
                  .join(' ')}
              </InlineNotice>
            ) : null}
            <div className="flex flex-col gap-3 medium:flex-row medium:items-center medium:justify-between">
              <Button variant="ghost" onClick={() => void navigate(checklistHref(template.id))} className="order-2 medium:order-1 medium:-ml-3">
                {t('run.later')}
              </Button>
              <Button
                variant="primary"
                size="lg"
                leadingIcon={Save}
                loading={saving}
                busyLabel={t('run.saving')}
                successLabel={t('run.savedShort')}
                success={saved}
                onClick={() => void save()}
                className="order-1 w-full medium:order-2 medium:w-auto"
                data-testid="run-save"
              >
                {t('run.save')}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </PageContainer>
  )
}

interface RunLineProps {
  index: number
  answer: ChecklistAnswer
  showErrors: boolean
  photo: LinePhoto | undefined
  photoBusy: boolean
  onAnswer: (index: number, result: ChecklistResult) => void
  onNote: (index: number, text: string) => void
  onAddPhoto: (index: number) => void
  onRemovePhoto: (index: number) => void
}

/** One line: its text, OK / Defect / N/A, and for a defect what is wrong and an optional photo. */
const RunLine = memo(function RunLine({ index, answer, showErrors, photo, photoBusy, onAnswer, onNote, onAddPhoto, onRemovePhoto }: RunLineProps) {
  const { t } = useTranslation('ship-checks')
  const { t: tAll } = useTranslation()
  const options = useMemo(
    () =>
      (['ok', 'defect', 'na'] as const).map((value) => ({
        value,
        label: tAll(`shipregister:checklists.results.${value}`),
      })),
    [tAll],
  )
  const unanswered = showErrors && answer.result === null
  const noteError = showErrors && answer.result === 'defect' && !answer.note?.trim() ? t('run.defectNoteRequired') : undefined
  return (
    <li
      className="@container/line flex list-none flex-col gap-3 px-4 py-4 medium:px-5"
      data-testid="run-line"
      data-line-index={index}
      data-result={answer.result ?? 'none'}
    >
      <div className="flex flex-col gap-3 @xl/line:flex-row @xl/line:items-center @xl/line:justify-between">
        <p className="min-w-0 text-body text-text @xl/line:flex-1">{answer.text}</p>
        <Segmented<ChecklistResult>
          options={options}
          value={(answer.result ?? '') as ChecklistResult}
          onChange={(value) => onAnswer(index, value)}
          label={t('run.resultLabel', { line: answer.text })}
          fullWidth
          className="@xl/line:w-80 @xl/line:shrink-0"
        />
      </div>
      {unanswered ? (
        <p className="text-label font-strong text-status-overdue-fg" data-testid="run-line-unanswered">
          {t('run.lineUnanswered')}
        </p>
      ) : null}
      {answer.result === 'defect' ? (
        <div className="flex flex-col gap-3" data-testid="run-defect">
          <NotesField label={t('run.defectNote')} hint={t('run.defectNoteHint')} value={answer.note ?? ''} rows={2} error={noteError} onChange={(text) => onNote(index, text)} data-testid="run-defect-note" />
          {photo ? (
            <div className="flex flex-wrap items-center gap-3">
              <img src={photo.url} alt={t('run.photoAlt', { line: answer.text })} className="block aspect-[4/3] h-20 rounded-field border border-border bg-surface-inset object-cover night:hidden" />
              <span className="hidden text-label text-text-muted night:inline">{t('run.photoAdded')}</span>
              <Button variant="ghost" leadingIcon={Trash2} onClick={() => onRemovePhoto(index)} data-testid="run-photo-remove">
                {t('run.removePhoto')}
              </Button>
            </div>
          ) : (
            <div>
              <Button variant="secondary" leadingIcon={Camera} loading={photoBusy} onClick={() => onAddPhoto(index)} data-testid="run-photo-add">
                {t('run.addPhoto')}
              </Button>
            </div>
          )}
        </div>
      ) : null}
    </li>
  )
})
