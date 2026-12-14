import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'

import { useDb } from '@/app/providers'
import { DetailTitle } from '@/app/shell/pageTitle'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import {
  addChecklistTemplateItem,
  deleteChecklistTemplate,
  deleteChecklistTemplateItem,
  getChecklistTemplateWithItems,
  moveChecklistTemplateItem,
  updateChecklistTemplate,
  updateChecklistTemplateItem,
  withTransaction,
} from '@/data/repositories'
import {
  AutosaveIndicator,
  Button,
  Card,
  Dialog,
  IconButton,
  InlineNotice,
  PageContainer,
  Segmented,
  Sheet,
  Skeleton,
  TextField,
  toast,
} from '@/design/components'
import { ArrowDown, ArrowUp, Check, Plus, RotateCcw, Trash2 } from '@/design/icons'
import { CHECKLIST_VERIFY_NOTE_KEY } from '@/domain/checklistTemplates'
import { groupBySection } from '@/domain/checklistRun'
import { CHECKLIST_FREQUENCIES, LSA_CATEGORIES, type ChecklistFrequency, type ChecklistTemplate, type ChecklistTemplateItem, type LsaCategory } from '@/domain/types'
import { readOptionalText, useImmediateSave } from '@/features/certificates/fieldUtils'
import { AutosaveField } from '@/features/ship/AutosaveField'

import { AutosaveText } from './AutosaveText'
import { lineMove } from './model'
import { CHECKLISTS_BASE, checklistHref } from './paths'

const LINE_MAX = 500
const SECTION_MAX = 100
const TITLE_MAX = 200

/** /ship/checklists/:templateId/edit */
export default function EditTemplateScreen({ autosaveDelay }: { autosaveDelay?: number } = {}) {
  const { templateId = '' } = useParams()
  const { t } = useTranslation('ship-checks')
  const db = useDb()
  const navigate = useNavigate()
  const [data, setData] = useState<{ template: ChecklistTemplate; items: ChecklistTemplateItem[] } | null | 'missing' | 'error'>(null)
  const [version, setVersion] = useState(0)
  useEffect(() => {
    let alive = true
    getChecklistTemplateWithItems(db, templateId)
      .then((found) => {
        if (alive) setData(found ?? 'missing')
      })
      .catch((err: unknown) => {
        reportError(err, { source: 'checklists.edit.load' })
        if (alive) setData('error')
      })
    return () => {
      alive = false
    }
  }, [db, templateId, version])

  if (data === null) {
    return (
      <PageContainer className="flex flex-col gap-4" aria-hidden data-testid="checklist-edit-loading">
        <Skeleton width="50%" height={32} />
        <Skeleton height={56} />
        <Skeleton height={320} />
      </PageContainer>
    )
  }
  if (data === 'missing' || data === 'error') {
    return (
      <PageContainer className="flex flex-col gap-3">
        <InlineNotice
          kind={data === 'error' ? 'error' : 'info'}
          action={
            data === 'error' ? (
              <Button variant="ghost" leadingIcon={RotateCcw} onClick={() => setVersion((v) => v + 1)}>
                {t('screen.retry')}
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => void navigate(CHECKLISTS_BASE, { replace: true })}>
                {t('screen.backToList')}
              </Button>
            )
          }
        >
          {data === 'error' ? t('screen.loadError') : t('screen.notFound')}
        </InlineNotice>
      </PageContainer>
    )
  }
  return (
    <TemplateEditor
      template={data.template}
      items={data.items}
      autosaveDelay={autosaveDelay}
      onItems={(items) => setData((prev) => (prev && typeof prev === 'object' ? { ...prev, items } : prev))}
      onTemplate={(template) => setData((prev) => (prev && typeof prev === 'object' ? { ...prev, template } : prev))}
    />
  )
}

interface TemplateEditorProps {
  template: ChecklistTemplate
  items: ChecklistTemplateItem[]
  autosaveDelay?: number
  onItems: (items: ChecklistTemplateItem[]) => void
  onTemplate: (template: ChecklistTemplate) => void
}

/**
 * Editing a checklist: rename it, set how often and for which equipment, rename sections, and add,
 * reword, remove and reorder lines with Move up / Move down (no dragging needed). Every change saves at
 * once. Records already saved keep their own copy of the lines, so nothing here changes them.
 */
function TemplateEditor({ template, items, autosaveDelay, onItems, onTemplate }: TemplateEditorProps) {
  const { t } = useTranslation('ship-checks')
  const { t: tAll } = useTranslation()
  const db = useDb()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [sectionSheet, setSectionSheet] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const meta = useImmediateSave('checklists.edit.meta')
  const sections = groupBySection(items)

  const structural = useCallback(
    async (fn: () => Promise<ChecklistTemplateItem[]>, source: string): Promise<boolean> => {
      setBusy(true)
      try {
        onItems(await fn())
        return true
      } catch (err) {
        reportError(err, { source })
        void haptics.error()
        toast({ message: t('edit.saveFailed'), kind: 'error' })
        return false
      } finally {
        setBusy(false)
      }
    },
    [onItems, t],
  )

  const reread = async (): Promise<ChecklistTemplateItem[]> => (await getChecklistTemplateWithItems(db, template.id))?.items ?? []

  const move = (index: number, direction: 'up' | 'down'): void => {
    if (busy) return
    const line = items[index]
    const step = lineMove(items, index, direction)
    if (!line || !step) return
    void structural(async () => {
      if (step.kind === 'swap') return moveChecklistTemplateItem(db, line.id, step.toIndex)
      await updateChecklistTemplateItem(db, line.id, { section: step.section ?? '' })
      return reread()
    }, 'checklists.edit.move').then((ok) => {
      if (ok) {
        void haptics.selection()
        // Keep the keyboard on the same button so a line can be walked step by step.
        requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-line-id="${line.id}"] [data-move="${direction}"]`)?.focus())
      }
    })
  }

  const addLine = (section: string | null, afterIndex: number): void => {
    if (busy) return
    let created: ChecklistTemplateItem | null = null
    void structural(async () => {
      created = await addChecklistTemplateItem(db, { templateId: template.id, text: t('edit.newLineText'), section, position: afterIndex + 1 })
      return reread()
    }, 'checklists.edit.add').then((ok) => {
      if (ok && created) focusLine((created as ChecklistTemplateItem).id)
    })
  }

  const removeLine = (line: ChecklistTemplateItem, index: number): void => {
    if (busy) return
    void structural(async () => {
      await deleteChecklistTemplateItem(db, line.id)
      return reread()
    }, 'checklists.edit.remove').then((ok) => {
      if (!ok) return
      toast({
        message: t('edit.lineRemoved'),
        kind: 'success',
        action: {
          label: t('edit.undo'),
          onAction: () =>
            void structural(async () => {
              await addChecklistTemplateItem(db, { templateId: template.id, text: line.text, section: line.section, linkedTypeKey: line.linkedTypeKey, position: index })
              return reread()
            }, 'checklists.edit.undo'),
        },
      })
    })
  }

  const renameSection = useCallback(
    async (lines: readonly ChecklistTemplateItem[], name: string | null): Promise<void> => {
      await withTransaction(db, async (tx) => {
        for (const line of lines) await updateChecklistTemplateItem(tx, line.id, { section: name ?? '' })
      })
      onItems(await reread())
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, onItems, template.id],
  )

  const addSection = async (name: string, firstLine: string): Promise<boolean> => {
    let created: ChecklistTemplateItem | null = null
    const ok = await structural(async () => {
      created = await addChecklistTemplateItem(db, { templateId: template.id, text: firstLine, section: name })
      return reread()
    }, 'checklists.edit.addSection')
    if (ok && created) focusLine((created as ChecklistTemplateItem).id)
    return ok
  }

  const confirmDelete = async (): Promise<void> => {
    setDeleting(true)
    try {
      await deleteChecklistTemplate(db, template.id)
      setDeleteOpen(false)
      void haptics.success()
      toast({ message: t('edit.deleted', { title: template.title }), kind: 'success' })
      void navigate(CHECKLISTS_BASE, { replace: true })
    } catch (err) {
      reportError(err, { source: 'checklists.edit.delete' })
      void haptics.error()
      toast({ message: t('edit.deleteFailed'), kind: 'error' })
    } finally {
      setDeleting(false)
    }
  }

  const titleParse = (raw: string) => {
    const v = raw.trim()
    if (!v) return { ok: false as const, error: 'required' }
    return v.length > TITLE_MAX ? { ok: false as const, error: 'tooLong' } : { ok: true as const, value: v }
  }
  const errorText = (code: string): string => t(`edit.errors.${code}`)

  return (
    <PageContainer className="flex flex-col gap-5" data-testid="checklist-edit" data-template-id={template.id}>
      <DetailTitle>{template.title}</DetailTitle>
      <InlineNotice kind="info" compact>
        {t('edit.snapshotNote')}
      </InlineNotice>

      <Card as="section" aria-label={t('edit.aboutTitle')} className="flex flex-col gap-4">
        <AutosaveField<string>
          label={t('edit.title')}
          initial={template.title}
          required
          parse={titleParse}
          formatError={errorText}
          save={async (title) => onTemplate(await updateChecklistTemplate(db, template.id, { title }))}
          source="checklists.edit.title"
          delay={autosaveDelay}
          enterKeyHint="done"
          data-testid="edit-title"
        />
        <div className="flex flex-col gap-1">
          <div className="flex min-h-5 items-end justify-between gap-3">
            <span id="edit-frequency-label" className="text-label font-strong text-text-muted">
              {t('edit.frequency')}
            </span>
            <AutosaveIndicator status={meta.status} onRetry={meta.retry} />
          </div>
          <Segmented<ChecklistFrequency>
            label={t('edit.frequency')}
            options={CHECKLIST_FREQUENCIES.map((f) => ({ value: f, label: tAll(`shipregister:checklists.frequency.${f}`) }))}
            value={template.frequency}
            onChange={(frequency) => void meta.run(async () => onTemplate(await updateChecklistTemplate(db, template.id, { frequency })))}
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-label font-strong text-text-muted">{t('edit.kind')}</span>
          <Segmented<LsaCategory>
            label={t('edit.kind')}
            options={LSA_CATEGORIES.map((c) => ({ value: c, label: tAll(`shipregister:categoryShort.${c}`) }))}
            value={template.kind}
            onChange={(kind) => void meta.run(async () => onTemplate(await updateChecklistTemplate(db, template.id, { kind })))}
          />
        </div>
      </Card>

      <div className="flex flex-col gap-6" data-testid="edit-sections" aria-busy={busy || undefined}>
        {sections.length === 0 ? <p className="text-body text-text-muted">{t('edit.noLines')}</p> : null}
        {sections.map((section, sIndex) => {
          const lines = section.lines.map((l) => l.line)
          const lastIndex = section.lines[section.lines.length - 1]?.index ?? items.length - 1
          return (
            <Card as="section" key={`${lines[0]?.id ?? sIndex}`} className="flex flex-col gap-3" data-testid="edit-section" aria-label={section.section ?? t('run.otherLines')}>
              <AutosaveField<string | null>
                key={`section-${lines[0]?.id ?? sIndex}`}
                label={t('edit.sectionName')}
                hint={section.section ? undefined : t('edit.sectionNameHint')}
                initial={section.section ?? ''}
                parse={readOptionalText(SECTION_MAX)}
                formatError={errorText}
                save={(name) => renameSection(lines, name)}
                source="checklists.edit.section"
                delay={autosaveDelay ?? 600}
                enterKeyHint="done"
                className="font-strong"
                data-testid="edit-section-name"
              />
              <ol className="m-0 flex list-none flex-col gap-0 border-t border-divider p-0" aria-label={t('edit.linesLabel')}>
                {section.lines.map(({ index, line }) => (
                  <li key={line.id} data-line-id={line.id} data-testid="edit-line" className="@container/edit border-b border-divider py-3 last:border-b-0">
                    <div className="flex flex-col gap-1 @xl/edit:flex-row @xl/edit:items-start @xl/edit:gap-2">
                      <div className="min-w-0 flex-1">
                        <AutosaveText
                          label={t('edit.lineLabel', { number: index + 1 })}
                          initial={line.text}
                          check={(v) => (!v ? t('edit.errors.lineRequired') : v.length > LINE_MAX ? t('edit.errors.tooLong') : null)}
                          save={async (text) => {
                            const updated = await updateChecklistTemplateItem(db, line.id, { text })
                            onItems(items.map((i) => (i.id === updated.id ? updated : i)))
                          }}
                          source="checklists.edit.line"
                          delay={autosaveDelay}
                          data-testid="edit-line-text"
                        />
                      </div>
                      <div className="-mr-3 flex shrink-0 items-center justify-end @xl/edit:mt-6">
                        <IconButton icon={ArrowUp} label={t('edit.moveUp', { line: line.text })} disabled={!lineMove(items, index, 'up')} onClick={() => move(index, 'up')} data-move="up" data-testid="edit-line-up" />
                        <IconButton icon={ArrowDown} label={t('edit.moveDown', { line: line.text })} disabled={!lineMove(items, index, 'down')} onClick={() => move(index, 'down')} data-move="down" data-testid="edit-line-down" />
                        <IconButton icon={Trash2} label={t('edit.removeLine', { line: line.text })} onClick={() => removeLine(line, index)} data-testid="edit-line-remove" />
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
              <div>
                <Button variant="ghost" leadingIcon={Plus} onClick={() => addLine(section.section, lastIndex)} className="-ml-3" data-testid="edit-add-line">
                  {t('edit.addLine')}
                </Button>
              </div>
            </Card>
          )
        })}
        <div className="flex flex-wrap gap-3">
          <Button variant="tonal" leadingIcon={Plus} onClick={() => setSectionSheet(true)} data-testid="edit-add-section">
            {t('edit.addSection')}
          </Button>
        </div>
      </div>

      {template.presetKey ? (
        <InlineNotice kind="caution" compact>
          {tAll(CHECKLIST_VERIFY_NOTE_KEY)}
        </InlineNotice>
      ) : null}

      <div className="flex flex-col gap-4 border-t border-divider pt-4 medium:flex-row medium:items-center medium:justify-between">
        <Button variant="danger-ghost" leadingIcon={Trash2} onClick={() => setDeleteOpen(true)} className="-ml-3" data-testid="edit-delete">
          {t('edit.delete')}
        </Button>
        <Button variant="primary" leadingIcon={Check} onClick={() => void navigate(checklistHref(template.id), { replace: true })} data-testid="edit-done">
          {t('edit.done')}
        </Button>
      </div>

      <AddSectionSheet key={`section-${sectionSheet}`} open={sectionSheet} onClose={() => setSectionSheet(false)} onAdd={addSection} />
      <Dialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        role="alertdialog"
        title={t('edit.deleteTitle', { title: template.title })}
        description={t('edit.deleteBody')}
        actions={
          <>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              {tAll('common:actions.cancel')}
            </Button>
            <Button variant="danger" leadingIcon={Trash2} loading={deleting} onClick={() => void confirmDelete()} data-testid="edit-delete-confirm">
              {t('edit.delete')}
            </Button>
          </>
        }
      />
    </PageContainer>
  )
}

/** A line just added gets focus with its text selected, ready to reword (after the list has re-rendered). */
function focusLine(id: string): void {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLInputElement>(`[data-line-id="${id}"] input`)
      el?.focus()
      el?.select()
    }),
  )
}

/** A new section needs a name and its first line (a section is the heading of the lines under it). */
function AddSectionSheet({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (name: string, firstLine: string) => Promise<boolean> }) {
  const { t } = useTranslation('ship-checks')
  const [name, setName] = useState('')
  const [line, setLine] = useState('')
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const nameError = tried && !name.trim() ? t('edit.errors.sectionRequired') : undefined
  const lineError = tried && !line.trim() ? t('edit.errors.lineRequired') : undefined
  const submit = async (): Promise<void> => {
    setTried(true)
    if (!name.trim() || !line.trim()) return
    setSaving(true)
    const ok = await onAdd(name.trim().slice(0, SECTION_MAX), line.trim().slice(0, LINE_MAX))
    setSaving(false)
    if (ok) onClose()
  }
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('edit.addSectionTitle')}
      actions={
        <Button variant="primary" leadingIcon={Plus} loading={saving} onClick={() => void submit()} data-testid="edit-section-submit">
          {t('edit.addSection')}
        </Button>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <TextField label={t('edit.sectionName')} value={name} required error={nameError} onChange={(e) => setName(e.target.value)} enterKeyHint="next" data-testid="edit-section-new-name" />
        <TextField label={t('edit.firstLine')} value={line} required error={lineError} onChange={(e) => setLine(e.target.value)} enterKeyHint="done" data-testid="edit-section-new-line" />
      </form>
    </Sheet>
  )
}
