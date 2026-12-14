import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { DetailTitle } from '@/app/shell/pageTitle'
import { deleteDefectAndFiles, getDefaultAttachmentStore } from '@/data/attachments'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { closeDefect, reopenDefect, updateDefect, type DefectPatch } from '@/data/repositories'
import { shipChecklistRecordHref } from '@/data/ship/defectLinks'
import {
  AutosaveIndicator,
  Button,
  Card,
  CardHeader,
  CardTitle,
  DateField,
  Dialog,
  Figures,
  KeyValue,
  ListGroup,
  ListItem,
  PageContainer,
  SelectField,
  Sheet,
  Tag,
  TextField,
  toast,
} from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { Check, CircleDashed, ClipboardList, LifeBuoy, RotateCcw, Trash2 } from '@/design/icons'
import type { Defect, Ymd } from '@/domain/types'
import { compareYmd } from '@/domain/ymd'

import { AutosaveNotes, SavedDateField } from '../register/fields'
import { useImmediateSave } from '../register/saveHooks'
import type { DefectEntry } from './model'

export interface DefectDetailProps {
  entry: DefectEntry
  /** The ship's equipment for the "Equipment" choice: id and label. */
  equipment: readonly { id: string; label: string }[]
  today: Ymd
  autosaveDelay?: number
  onSaved: (defect: Defect) => void
  onDeleted: (id: string) => void
  onOpenItem: (id: string) => void
  onOpenRecord: (href: string) => void
}

const NONE = '__none__'

/** One defect: what is wrong, since when, what it concerns, where it was found, and Close (date and note). */
export function DefectDetail({ entry, equipment, today, autosaveDelay, onSaved, onDeleted, onOpenItem, onOpenRecord }: DefectDetailProps) {
  const { t, i18n } = useTranslation('ship-equipment')
  const db = useDb()
  const { defect, link } = entry
  const open = defect.closedDate === null
  const formatDate = (ymd: string): string => formatYmdDisplay(ymd, i18n.language)
  const [closeOpen, setCloseOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const itemSave = useImmediateSave('ship.defect.item')

  const save = async (patch: DefectPatch): Promise<void> => {
    onSaved(await updateDefect(db, defect.id, patch))
  }

  const run = async (fn: () => Promise<Defect>, done: string, source: string): Promise<boolean> => {
    setBusy(true)
    try {
      onSaved(await fn())
      void haptics.success()
      toast({ message: done, kind: 'success' })
      return true
    } catch (err) {
      reportError(err, { source })
      void haptics.error()
      toast({ message: t('defects.saveFailed'), kind: 'error' })
      return false
    } finally {
      setBusy(false)
    }
  }

  const confirmDelete = async (): Promise<void> => {
    setBusy(true)
    try {
      await deleteDefectAndFiles(db, getDefaultAttachmentStore(), defect.id)
      setDeleteOpen(false)
      void haptics.success()
      toast({ message: t('defects.deleted'), kind: 'success' })
      onDeleted(defect.id)
    } catch (err) {
      reportError(err, { source: 'ship.defect.delete' })
      void haptics.error()
      toast({ message: t('defects.saveFailed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const itemOptions = [{ value: NONE, label: t('defects.noEquipment') }, ...equipment.map((e) => ({ value: e.id, label: e.label }))]

  return (
    <PageContainer className="flex flex-col gap-4 medium:gap-5" data-testid="defect-detail" data-defect-id={defect.id} data-open={open ? 'true' : 'false'}>
      <header className="flex flex-col gap-2">
        <DetailTitle>{t('defects.titleOn', { date: formatDate(defect.openedDate) })}</DetailTitle>
        <div className="flex flex-wrap items-center gap-2">
          <Tag size="md" icon={open ? CircleDashed : Check} label={open ? t('defectWords.open') : t('defectWords.closed')} data-testid="defect-state" />
        </div>
      </header>

      {open ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" leadingIcon={Check} onClick={() => setCloseOpen(true)} data-testid="defect-close">
            {t('defects.closeAction')}
          </Button>
          <p className="min-w-0 flex-1 basis-60 text-body text-text-muted">{t('defects.closeHint')}</p>
        </div>
      ) : (
        <Card as="section" aria-labelledby="defect-closed-title" className="flex flex-col gap-3" data-testid="defect-closed">
          <CardHeader
            trailing={
              <Button
                variant="ghost"
                leadingIcon={RotateCcw}
                loading={busy}
                onClick={() => void run(() => reopenDefect(db, defect.id), t('defects.reopened'), 'ship.defect.reopen')}
                className="-mr-3"
                data-testid="defect-reopen"
              >
                {t('defects.reopen')}
              </Button>
            }
          >
            <CardTitle id="defect-closed-title" as="h3">
              {t('defects.closedTitle')}
            </CardTitle>
          </CardHeader>
          <KeyValue
            rows={[
              { label: t('defects.closedDate'), value: defect.closedDate ? <Figures text={formatDate(defect.closedDate)} /> : '' },
              { label: t('defects.closingNote'), value: defect.closingNote ?? '' },
            ]}
          />
        </Card>
      )}

      <Card as="section" aria-labelledby="defect-what-title" className="flex flex-col gap-4">
        <CardHeader>
          <CardTitle id="defect-what-title" as="h3">
            {t('defects.what')}
          </CardTitle>
        </CardHeader>
        <AutosaveNotes
          label={t('defects.description')}
          initial={defect.description}
          required
          requiredText={t('defects.descriptionRequired')}
          maxLength={2000}
          tooLongText={t('errors.tooLong')}
          save={(description) => save({ description: description ?? defect.description })}
          source="ship.defect.description"
          delay={autosaveDelay}
          data-testid="defect-field-description"
        />
        <SavedDateField
          label={t('defects.openedDate')}
          value={defect.openedDate}
          today={today}
          max={defect.closedDate ?? today}
          clearable={false}
          save={async (openedDate) => {
            if (openedDate) await save({ openedDate })
          }}
          source="ship.defect.opened"
          data-testid="defect-field-opened"
        />
        <SelectField<string>
          label={t('defects.equipment')}
          hint={t('defects.equipmentHint')}
          options={itemOptions}
          value={defect.lsaItemId ?? NONE}
          autosave={<AutosaveIndicator status={itemSave.status} onRetry={itemSave.retry} />}
          onChange={(value) => void itemSave.run(() => save({ lsaItemId: value === NONE ? null : value }))}
        />
      </Card>

      {entry.item || link ? (
        <section aria-labelledby="defect-links-title" className="flex flex-col gap-2" data-testid="defect-links">
          <h3 id="defect-links-title" className="text-title font-strong text-text">
            {t('defects.links')}
          </h3>
          <ListGroup label={t('defects.links')}>
            {entry.item ? (
              <ListItem
                leadingIcon={LifeBuoy}
                title={entry.itemLabel ?? ''}
                supporting={t('defects.openEquipment')}
                chevron
                onSelect={() => onOpenItem(entry.item?.id ?? '')}
                data-testid="defect-link-item"
              />
            ) : null}
            {link ? (
              <ListItem
                leadingIcon={ClipboardList}
                title={link.templateTitle}
                supporting={
                  <>
                    <Figures text={t('defects.foundOn', { date: formatDate(link.performedDate) })} />
                    <span className="mt-0.5 block">{link.lineText}</span>
                  </>
                }
                chevron
                onSelect={() => onOpenRecord(shipChecklistRecordHref(link.recordId))}
                data-testid="defect-link-record"
              />
            ) : null}
          </ListGroup>
        </section>
      ) : null}

      <div className="border-t border-divider pt-4">
        <Button variant="danger-ghost" leadingIcon={Trash2} onClick={() => setDeleteOpen(true)} className="-ml-3" data-testid="defect-delete">
          {t('defects.delete')}
        </Button>
      </div>

      {closeOpen ? (
        <CloseDefectSheet
          openedDate={defect.openedDate}
          today={today}
          busy={busy}
          onClose={() => setCloseOpen(false)}
          onSave={(closedDate, closingNote) =>
            void run(() => closeDefect(db, defect.id, { closedDate, closingNote }), t('defects.closedDone'), 'ship.defect.close').then((ok) => {
              if (ok) setCloseOpen(false)
            })
          }
        />
      ) : null}
      <Dialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        role="alertdialog"
        title={t('defects.deleteTitle')}
        description={t('defects.deleteBody')}
        actions={
          <>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              {t('common:actions.cancel')}
            </Button>
            <Button variant="danger" leadingIcon={Trash2} loading={busy} onClick={() => void confirmDelete()} data-testid="defect-delete-confirm">
              {t('defects.delete')}
            </Button>
          </>
        }
      />
    </PageContainer>
  )
}

/** Close with the date it was put right and a note saying how. */
function CloseDefectSheet({ openedDate, today, busy, onClose, onSave }: { openedDate: Ymd; today: Ymd; busy: boolean; onClose: () => void; onSave: (date: Ymd, note: string) => void }) {
  const { t } = useTranslation('ship-equipment')
  const [date, setDate] = useState<Ymd | null>(today)
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<{ date?: string; note?: string }>({})
  const submit = (): void => {
    const next: typeof errors = {}
    if (!date) next.date = t('defects.closedDateRequired')
    else if (compareYmd(date, openedDate) < 0) next.date = t('defects.closedBeforeOpened')
    if (!note.trim()) next.note = t('defects.closingNoteRequired')
    setErrors(next)
    if (next.date || next.note || !date) return
    onSave(date, note.trim())
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title={t('defects.closeTitle')}
      description={t('defects.closeBody')}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button variant="primary" leadingIcon={Check} loading={busy} onClick={submit} data-testid="defect-close-save">
            {t('defects.closeAction')}
          </Button>
        </>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-4 pb-2"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <DateField label={t('defects.closedDate')} value={date} today={today} min={openedDate} max={today} quick={['today', 'yesterday']} error={errors.date} onChange={setDate} />
        <TextField
          label={t('defects.closingNote')}
          hint={t('defects.closingNoteHint')}
          value={note}
          error={errors.note}
          autoComplete="off"
          enterKeyHint="done"
          onChange={(e) => {
            setNote(e.target.value)
            setErrors((x) => ({ ...x, note: undefined }))
          }}
          data-testid="defect-closing-note"
        />
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
    </Sheet>
  )
}
