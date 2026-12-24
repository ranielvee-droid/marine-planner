import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DetailTitle } from '@/app/shell/pageTitle'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import type { OwnQuestionInput } from '@/data/repositories'
import { Button, PageContainer, SelectField, TextAreaField, TextField, toast, useFieldValidation } from '@/design/components'
import { STUDY_TEXT_MAX } from '@/domain/schemas'
import { STUDY_CATEGORIES, type StudyCategory, type StudyQuestion } from '@/domain/study'

export interface QuestionFormProps {
  /** The question to change; null for a new one. */
  question: StudyQuestion | null
  /** Subject to start from. */
  category: StudyCategory
  onSave: (input: OwnQuestionInput) => Promise<StudyQuestion>
  onSaved: (question: StudyQuestion) => void
  onCancel: () => void
}

/** Writing an own question: only the question and its answer are needed. Without wrong answers it is a card. */
export function QuestionForm({ question, category: initialCategory, onSave, onSaved, onCancel }: QuestionFormProps) {
  const { t } = useTranslation('study')
  const formRef = useRef<HTMLFormElement>(null)
  const [category, setCategory] = useState<StudyCategory>(question?.category ?? initialCategory)
  const [prompt, setPrompt] = useState(question?.prompt ?? '')
  const [answer, setAnswer] = useState(question?.answer ?? '')
  const [wrong, setWrong] = useState<readonly [string, string, string]>([question?.wrong[0] ?? '', question?.wrong[1] ?? '', question?.wrong[2] ?? ''])
  const [explanation, setExplanation] = useState(question?.explanation ?? '')
  const [reference, setReference] = useState(question?.reference ?? '')
  const [saving, setSaving] = useState(false)

  const same = (a: string, b: string): boolean => a.trim() !== '' && a.trim().toLowerCase() === b.trim().toLowerCase()
  const promptCheck = useFieldValidation(prompt, (v) => (v.trim() ? null : t('form.promptRequired')))
  const answerCheck = useFieldValidation(answer, (v) => (v.trim() ? null : t('form.answerRequired')))
  const twice = (i: number): string | null => (same(wrong[i] ?? '', answer) || wrong.some((other, j) => j < i && same(wrong[i] ?? '', other)) ? t('form.twice') : null)
  const wrongChecks = [useFieldValidation(wrong[0], () => twice(0)), useFieldValidation(wrong[1], () => twice(1)), useFieldValidation(wrong[2], () => twice(2))]

  const submit = async (): Promise<void> => {
    if (saving) return
    const checks = [promptCheck, answerCheck, ...wrongChecks].map((c) => c.reveal())
    if (checks.includes(false)) {
      void haptics.error()
      // The messages are drawn first, then the first field with one takes the focus.
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    setSaving(true)
    try {
      const saved = await onSave({ id: question?.id, category, prompt, answer, wrong: wrong.filter((w) => w.trim()), explanation, reference })
      void haptics.success()
      toast({ message: t(question ? 'form.changed' : 'form.added'), kind: 'success' })
      onSaved(saved)
    } catch (err) {
      reportError(err, { source: 'study.saveQuestion' })
      void haptics.error()
      toast({ message: t('saveFailed'), kind: 'error' })
      setSaving(false)
    }
  }

  return (
    <PageContainer variant="form" className="flex flex-col gap-5" data-testid="study-form">
      <DetailTitle>{t(question ? 'form.editTitle' : 'form.newTitle')}</DetailTitle>
      <form
        ref={formRef}
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <SelectField<StudyCategory> label={t('questions.subject')} options={STUDY_CATEGORIES.map((c) => ({ value: c, label: t(`category.${c}`) }))} value={category} onChange={setCategory} />
        <TextAreaField label={t('form.prompt')} required rows={3} maxLength={STUDY_TEXT_MAX.prompt} value={prompt} error={promptCheck.error} onBlur={promptCheck.onBlur} onChange={(e) => setPrompt(e.target.value)} data-testid="study-form-prompt" />
        <TextField label={t('form.answer')} required maxLength={STUDY_TEXT_MAX.choice} autoComplete="off" value={answer} error={answerCheck.error} onBlur={answerCheck.onBlur} onChange={(e) => setAnswer(e.target.value)} data-testid="study-form-answer" />
        <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0" aria-describedby="study-form-wrong-hint">
          <legend className="p-0 pb-1 text-body-lg font-strong text-text">{t('form.wrongTitle')}</legend>
          <p id="study-form-wrong-hint" className="text-label text-text-muted">
            {t('form.wrongHint')}
          </p>
          {([0, 1, 2] as const).map((i) => (
            <TextField
              key={i}
              label={t('form.wrong', { n: i + 1 })}
              maxLength={STUDY_TEXT_MAX.choice}
              autoComplete="off"
              value={wrong[i]}
              error={wrongChecks[i]?.error}
              onBlur={wrongChecks[i]?.onBlur}
              onChange={(e) => setWrong((list) => list.map((w, j) => (j === i ? e.target.value : w)) as unknown as typeof list)}
              data-testid={`study-form-wrong-${i + 1}`}
            />
          ))}
        </fieldset>
        <TextAreaField label={t('form.explanation')} rows={3} maxLength={STUDY_TEXT_MAX.explanation} value={explanation} onChange={(e) => setExplanation(e.target.value)} data-testid="study-form-explanation" />
        <TextField label={t('form.reference')} hint={t('form.referenceHint')} maxLength={STUDY_TEXT_MAX.reference} autoComplete="off" value={reference} onChange={(e) => setReference(e.target.value)} data-testid="study-form-reference" />
        <div className="flex flex-wrap items-center gap-3 border-t border-divider pt-4">
          <Button type="button" variant="ghost" onClick={onCancel} disabled={saving} data-testid="study-form-cancel">
            {t('form.cancel')}
          </Button>
          <Button type="submit" variant="primary" loading={saving} busyLabel={t('form.saving')} className="ml-auto" data-testid="study-form-save">
            {t(question ? 'form.saveChanges' : 'form.save')}
          </Button>
        </div>
      </form>
    </PageContainer>
  )
}
