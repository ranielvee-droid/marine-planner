import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { DetailTitle } from '@/app/shell/pageTitle'
import { deleteLsaItemAndFiles, getDefaultAttachmentStore } from '@/data/attachments'
import { requestAlertsReschedule } from '@/data/platform/alertsRescheduler'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import {
  createLsaDue,
  deleteLsaDue,
  deleteServiceLogEntry,
  listServiceLog,
  markLsaDueDone,
  setLsaItemStatusOverride,
  updateLsaDue,
  updateLsaItem,
  updateServiceLogEntry,
  type LsaItemPatch,
  type LsaItemWithDues,
} from '@/data/repositories'
import {
  AutosaveIndicator,
  Button,
  Card,
  CardHeader,
  CardTitle,
  Dialog,
  FactList,
  Figures,
  ListGroup,
  ListItem,
  PageContainer,
  PillGroup,
  Sheet,
  Tag,
  TextField,
  toast,
} from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { useSuccessFlash } from '@/design/motionHooks'
import { Check, CircleDashed, ClipboardList, History, Pencil, Plus, Trash2 } from '@/design/icons'
import { getLsaPreset, type LsaPreset } from '@/domain/shipPresets'
import { type DueWithStatus } from '@/domain/shipDue'
import { LSA_STATUS_OVERRIDES, type Defect, type LsaCategory, type LsaDue, type LsaServiceLog, type LsaStatusOverride, type Person, type Ymd } from '@/domain/types'
import { AutosaveField } from '@/features/ship/AutosaveField'

import { dueLine, dueName, dueScheduleText } from '../register/labels'
import { AutosaveNotes, SavedDateField } from '../register/fields'
import { readOptionalText, useImmediateSave } from '../register/saveHooks'
import { DueStatusChip, FlagTag, VerifyNote } from '../register/parts'
import { DueSheet, LogSheet, ReplaceSheet, type DueDraft } from './DueSheets'
import type { EquipmentEntry } from './model'
import { PhotoSection } from './PhotoSection'
import { TypePicker } from './TypePicker'
import type { PhotoApi } from './usePhoto'

export interface EquipmentDetailProps {
  entry: EquipmentEntry
  /** Defects that name this item, open first. */
  defects: readonly Defect[]
  person: Person | null
  today: Ymd
  /** inline: the photo slot in the detail; panel: the third panel has it (>= 1200 dp). */
  photoLayout: 'inline' | 'panel'
  photo: PhotoApi
  autosaveDelay?: number
  onSaved: (entry: LsaItemWithDues) => void
  onDeleted: (id: string) => void
  onOpenDefect: (id: string) => void
  onAddDefect: () => void
}

type Translate = (key: string, options?: Record<string, unknown>) => string

/**
 * One LSA/FFA item: its status, the tracked dates with a one-tap "Mark done" each, the photo, the fields
 * (each saves itself), in service or not, the service history, its defects and Delete.
 */
export function EquipmentDetail({ entry, defects, person, today, photoLayout, photo, autosaveDelay, onSaved, onDeleted, onOpenDefect, onAddDefect }: EquipmentDetailProps) {
  const { t, i18n } = useTranslation('ship-equipment')
  const tAll: Translate = useCallback((key, options) => t(key, options ?? {}), [t])
  const db = useDb()
  const { item, dues, status } = entry
  const formatDate = useCallback((ymd: string): string => formatYmdDisplay(ymd, i18n.language), [i18n.language])
  const preset = getLsaPreset(item.typeKey)

  const [history, setHistory] = useState<LsaServiceLog[] | null>(null)
  const [historyVersion, setHistoryVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  const [doneSignal, setDoneSignal] = useState<{ dueId: string; n: number } | null>(null)
  const [replaceFor, setReplaceFor] = useState<LsaDue | null>(null)
  const [dueSheet, setDueSheet] = useState<{ due: LsaDue | null; key: number } | null>(null)
  const [logFor, setLogFor] = useState<LsaServiceLog | null>(null)
  const [typeOpen, setTypeOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  useEffect(() => {
    let alive = true
    listServiceLog(db, { itemId: item.id })
      .then((rows) => {
        if (alive) setHistory(rows)
      })
      .catch((err: unknown) => {
        reportError(err, { source: 'ship.equipment.history' })
        if (alive) setHistory([])
      })
    return () => {
      alive = false
    }
  }, [db, item.id, historyVersion])

  const afterSave = useCallback(
    (next: LsaItemWithDues) => {
      onSaved(next)
      requestAlertsReschedule(db)
    },
    [db, onSaved],
  )
  const saveItem = useCallback(
    async (patch: LsaItemPatch): Promise<void> => {
      const updated = await updateLsaItem(db, item.id, patch)
      afterSave({ item: updated, dues })
    },
    [db, item.id, dues, afterSave],
  )
  const replaceDue = (updated: LsaDue): void => afterSave({ item, dues: dues.map((d) => (d.id === updated.id ? updated : d)) })

  const markDone = async (due: LsaDue, newExpiryDate?: Ymd): Promise<void> => {
    if (due.mode === 'expiry' && !newExpiryDate) {
      setReplaceFor(due)
      return
    }
    setBusy(true)
    try {
      const result = await markLsaDueDone(db, due.id, { by: person?.fullName?.trim() || null, ...(newExpiryDate ? { newExpiryDate } : {}) })
      replaceDue(result.due)
      setReplaceFor(null)
      setHistoryVersion((v) => v + 1)
      setDoneSignal((s) => ({ dueId: due.id, n: (s?.n ?? 0) + 1 }))
      void haptics.success()
      const next = result.log.nextDueAfter
      toast({
        message: next ? t('markDone.doneNext', { label: dueName(due, tAll), date: formatDate(next) }) : t('markDone.done', { label: dueName(due, tAll) }),
        kind: 'success',
      })
    } catch (err) {
      reportError(err, { source: 'ship.equipment.markDone' })
      void haptics.error()
      toast({ message: t('markDone.failed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const saveDue = async (draft: DueDraft): Promise<void> => {
    const editing = dueSheet?.due ?? null
    setBusy(true)
    try {
      const fields = {
        kind: draft.kind,
        customLabel: draft.customLabel,
        mode: draft.mode,
        intervalMonths: draft.intervalMonths,
        lastDoneDate: draft.mode === 'interval' ? draft.lastDoneDate : undefined,
        expiryDate: draft.mode === 'expiry' ? draft.expiryDate : undefined,
        overrideNextDue: draft.overrideNextDue,
      }
      if (editing) replaceDue(await updateLsaDue(db, editing.id, fields))
      else afterSave({ item, dues: [...dues, await createLsaDue(db, { itemId: item.id, ...fields })] })
      setDueSheet(null)
      toast({ message: editing ? t('dueSheet.saved') : t('dueSheet.added'), kind: 'success' })
    } catch (err) {
      reportError(err, { source: 'ship.equipment.due' })
      void haptics.error()
      toast({ message: t('dueSheet.failed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const removeDue = async (): Promise<void> => {
    const editing = dueSheet?.due
    if (!editing) return
    setBusy(true)
    try {
      await deleteLsaDue(db, editing.id)
      afterSave({ item, dues: dues.filter((d) => d.id !== editing.id) })
      setDueSheet(null)
      setHistoryVersion((v) => v + 1)
      toast({ message: t('dueSheet.removed'), kind: 'success' })
    } catch (err) {
      reportError(err, { source: 'ship.equipment.dueRemove' })
      void haptics.error()
      toast({ message: t('dueSheet.failed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const latestByDue = new Map<string, string>()
  for (const entryLog of history ?? []) if (!latestByDue.has(entryLog.dueId)) latestByDue.set(entryLog.dueId, entryLog.id)

  const saveLog = async (patch: { doneDate: Ymd; doneBy: string | null; note: string | null; newExpiryDate?: Ymd }): Promise<void> => {
    if (!logFor) return
    setBusy(true)
    try {
      const result = await updateServiceLogEntry(db, logFor.id, patch)
      replaceDue(result.due)
      setLogFor(null)
      setHistoryVersion((v) => v + 1)
      toast({ message: t('logSheet.saved'), kind: 'success' })
    } catch (err) {
      reportError(err, { source: 'ship.equipment.log' })
      void haptics.error()
      toast({ message: t('logSheet.failed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }
  const deleteLog = async (): Promise<void> => {
    if (!logFor) return
    setBusy(true)
    try {
      await deleteServiceLogEntry(db, logFor.id)
      setLogFor(null)
      setHistoryVersion((v) => v + 1)
      toast({ message: t('logSheet.deleted'), kind: 'success' })
    } catch (err) {
      reportError(err, { source: 'ship.equipment.logDelete' })
      void haptics.error()
      toast({ message: t('logSheet.failed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const confirmDelete = async (): Promise<void> => {
    setBusy(true)
    try {
      const result = await deleteLsaItemAndFiles(db, getDefaultAttachmentStore(), item.id)
      setDeleteOpen(false)
      void haptics.success()
      toast({ message: t('delete.done', { label: entry.label }), kind: 'success' })
      if (result.failedFiles.length > 0) toast({ message: t('delete.filesLeft'), kind: 'info' })
      requestAlertsReschedule(db)
      onDeleted(item.id)
    } catch (err) {
      reportError(err, { source: 'ship.equipment.delete' })
      void haptics.error()
      toast({ message: t('delete.failed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const changeType = async (next: { typeKey: string | null; customType: string | null; category?: LsaCategory }): Promise<void> => {
    try {
      await saveItem(next)
      setTypeOpen(false)
      toast({ message: t('detail.typeChanged'), kind: 'success' })
    } catch (err) {
      reportError(err, { source: 'ship.equipment.type' })
      void haptics.error()
      toast({ message: t('detail.saveFailed'), kind: 'error' })
    }
  }

  const common = { delay: autosaveDelay, formatError: (key: string) => t(`errors.${key}`) }
  const openDefects = defects.filter((d) => d.closedDate === null)
  const historyRows = history ?? []

  return (
    <PageContainer className="flex flex-col gap-4 medium:gap-5" data-testid="equipment-detail" data-item-id={item.id}>
      <header className="flex flex-col gap-2">
        <DetailTitle data-testid="equipment-detail-title">{entry.label}</DetailTitle>
        <FactList size="body" facts={[item.location || t('list.noLocation'), t(`shipregister:categories.${item.category}`)]} />
        <div className="flex flex-wrap items-center gap-2">
          {dues.length > 0 ? <DueStatusChip status={status.status} size="md" data-testid="equipment-detail-status" /> : null}
          <FlagTag flag={status.flag} size="md" />
        </div>
      </header>

      <Card as="section" aria-labelledby="equipment-dues-title" className="flex flex-col gap-3" data-testid="equipment-dues">
        <CardHeader
          trailing={
            <Button variant="ghost" leadingIcon={Plus} onClick={() => setDueSheet({ due: null, key: Date.now() })} className="-mr-3 whitespace-nowrap" data-testid="due-add">
              {t('detail.addDate')}
            </Button>
          }
        >
          <CardTitle id="equipment-dues-title" as="h3">
            {t('detail.dates')}
          </CardTitle>
        </CardHeader>
        {status.dues.length === 0 ? (
          <p className="text-body text-text-muted">{entry.counted ? t('detail.noDatesCounted') : t('detail.noDates')}</p>
        ) : (
          <ul className="-mx-4 my-0 flex list-none flex-col p-0 medium:-mx-5" aria-label={t('detail.dates')}>
            {status.dues.map((row, index) => (
              <DueRow
                key={row.due.id}
                row={row}
                first={index === 0}
                busy={busy}
                flash={doneSignal?.dueId === row.due.id ? doneSignal.n : 0}
                formatDate={formatDate}
                t={tAll}
                onMarkDone={() => void markDone(row.due)}
                onEdit={() => setDueSheet({ due: row.due, key: Date.now() })}
              />
            ))}
          </ul>
        )}
        {preset && preset.dues.length > 0 ? <VerifyNote /> : null}
      </Card>

      {photoLayout === 'inline' ? (
        <section aria-labelledby="equipment-photo-title" className="flex flex-col gap-2">
          <h3 id="equipment-photo-title" className="text-title font-strong text-text">
            {t('photo.title')}
          </h3>
          <PhotoSection label={`${entry.label}, ${item.location}`} api={photo} className="max-w-sm" />
        </section>
      ) : null}

      <Card as="section" aria-labelledby="equipment-details-title" className="@container/details flex flex-col gap-4">
        <CardHeader>
          <CardTitle id="equipment-details-title" as="h3">
            {t('detail.details')}
          </CardTitle>
        </CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1" data-testid="equipment-type-row">
          <div className="min-w-0">
            <p className="text-label font-strong text-text-muted">{t('create.type')}</p>
            <p className="text-body break-words text-text">{entry.label}</p>
          </div>
          <Button variant="ghost" leadingIcon={Pencil} onClick={() => setTypeOpen(true)} className="-mr-3" data-testid="equipment-change-type">
            {t('create.changeType')}
          </Button>
        </div>
        <div className="grid grid-cols-1 gap-4 @min-[36rem]/details:grid-cols-2">
          <AutosaveField<string>
            {...common}
            label={t('create.location')}
            required
            autoComplete="off"
            initial={item.location}
            parse={(raw) => {
              const v = raw.trim()
              if (!v) return { ok: false, error: 'locationRequired' }
              return v.length > 200 ? { ok: false, error: 'tooLong' } : { ok: true, value: v }
            }}
            save={(location) => saveItem({ location })}
            source="ship.equipment.location"
            data-testid="equipment-field-location"
          />
          <AutosaveField<number>
            {...common}
            label={t('create.quantity')}
            numeric
            inputMode="numeric"
            autoComplete="off"
            initial={String(item.quantity)}
            parse={(raw) => {
              const n = Number(raw.trim())
              return Number.isInteger(n) && n >= 0 && n <= 100_000 ? { ok: true, value: n } : { ok: false, error: 'quantity' }
            }}
            save={(quantity) => saveItem({ quantity })}
            source="ship.equipment.quantity"
            data-testid="equipment-field-quantity"
          />
          <AutosaveField<string | null>
            {...common}
            label={t('create.serial')}
            numeric
            autoComplete="off"
            initial={item.serialNumber ?? ''}
            parse={readOptionalText(100)}
            save={(serialNumber) => saveItem({ serialNumber })}
            source="ship.equipment.serial"
            data-testid="equipment-field-serial"
          />
          <AutosaveField<string | null>
            {...common}
            label={t('detail.makeModel')}
            autoComplete="off"
            enterKeyHint="done"
            initial={item.makeModel ?? ''}
            parse={readOptionalText(200)}
            save={(makeModel) => saveItem({ makeModel })}
            source="ship.equipment.makeModel"
            data-testid="equipment-field-make"
          />
          <SavedDateField
            label={t('detail.manufactured')}
            value={item.manufactureDate}
            today={today}
            max={today}
            save={(manufactureDate) => saveItem({ manufactureDate })}
            source="ship.equipment.manufactured"
            data-testid="equipment-field-manufactured"
          />
        </div>
        <AutosaveNotes
          label={t('detail.notes')}
          initial={item.notes ?? ''}
          save={(notes) => saveItem({ notes })}
          source="ship.equipment.notes"
          delay={autosaveDelay}
          tooLongText={t('errors.tooLong')}
          data-testid="equipment-field-notes"
        />
      </Card>

      <InServiceCard override={item.statusOverride} itemId={item.id} onSaved={(updated) => afterSave({ item: updated, dues })} />

      <Card as="section" aria-labelledby="equipment-history-title" className="flex flex-col gap-3" data-testid="equipment-history">
        <CardHeader>
          <CardTitle id="equipment-history-title" as="h3">
            {t('detail.history')}
          </CardTitle>
        </CardHeader>
        {history === null ? null : historyRows.length === 0 ? (
          <p className="text-body text-text-muted">{t('detail.historyEmpty')}</p>
        ) : (
          <ListGroup variant="plain" label={t('detail.history')} className="-mx-4 medium:-mx-5">
            {historyRows.map((log) => {
              const due = dues.find((d) => d.id === log.dueId)
              const name = dueName({ kind: log.kind, customLabel: due?.customLabel ?? null }, tAll)
              return (
                <ListItem
                  key={log.id}
                  leadingIcon={History}
                  data-testid="history-row"
                  title={<Figures text={t('detail.historyDone', { label: name, date: formatDate(log.doneDate) })} />}
                  supporting={<FactList facts={[log.doneBy ? t('detail.historyBy', { name: log.doneBy }) : null, log.note]} />}
                  chevron
                  onSelect={() => setLogFor(log)}
                />
              )
            })}
          </ListGroup>
        )}
      </Card>

      <Card as="section" aria-labelledby="equipment-defects-title" className="flex flex-col gap-3" data-testid="equipment-defects">
        <CardHeader
          trailing={
            <Button variant="ghost" leadingIcon={Plus} onClick={onAddDefect} className="-mr-3 whitespace-nowrap" data-testid="equipment-add-defect">
              {t('detail.addDefect')}
            </Button>
          }
        >
          <CardTitle id="equipment-defects-title" as="h3">
            {t('detail.defects')}
          </CardTitle>
        </CardHeader>
        {defects.length === 0 ? (
          <p className="text-body text-text-muted">{t('detail.defectsEmpty')}</p>
        ) : (
          <>
            {openDefects.length > 0 ? <p className="text-body text-text">{t('detail.defectsOpen', { count: openDefects.length })}</p> : null}
            <ListGroup variant="plain" label={t('detail.defects')} className="-mx-4 medium:-mx-5">
              {defects.map((d) => (
                <ListItem
                  key={d.id}
                  leadingIcon={ClipboardList}
                  title={d.description}
                  supporting={<Figures text={d.closedDate ? t('detail.defectClosed', { date: formatDate(d.closedDate) }) : t('detail.defectOpened', { date: formatDate(d.openedDate) })} />}
                  trailing={<Tag size="sm" icon={d.closedDate ? Check : CircleDashed} label={d.closedDate ? t('defectWords.closed') : t('defectWords.open')} />}
                  chevron
                  onSelect={() => onOpenDefect(d.id)}
                />
              ))}
            </ListGroup>
          </>
        )}
      </Card>

      <div className="border-t border-divider pt-4">
        <Button variant="danger-ghost" leadingIcon={Trash2} onClick={() => setDeleteOpen(true)} className="-ml-3" data-testid="equipment-delete">
          {t('delete.action')}
        </Button>
      </div>

      <ReplaceSheet key={replaceFor?.id ?? 'none'} due={replaceFor} today={today} busy={busy} onClose={() => setReplaceFor(null)} onSave={(date) => replaceFor && void markDone(replaceFor, date)} />
      {dueSheet ? (
        <DueSheet
          key={dueSheet.key}
          open
          due={dueSheet.due}
          today={today}
          busy={busy}
          onClose={() => setDueSheet(null)}
          onSave={(draft) => void saveDue(draft)}
          onRemove={dueSheet.due ? () => void removeDue() : undefined}
        />
      ) : null}
      <LogSheet
        key={logFor?.id ?? 'none'}
        entry={logFor}
        due={logFor ? (dues.find((d) => d.id === logFor.dueId) ?? null) : null}
        latest={logFor ? latestByDue.get(logFor.dueId) === logFor.id : false}
        today={today}
        busy={busy}
        onClose={() => setLogFor(null)}
        onSave={(patch) => void saveLog(patch)}
        onDelete={() => void deleteLog()}
      />
      <ChangeTypeSheet open={typeOpen} current={preset} category={item.category} onClose={() => setTypeOpen(false)} onChange={(next) => void changeType(next)} />
      <Dialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        role="alertdialog"
        title={t('delete.title', { label: entry.label })}
        description={openDefects.length > 0 || defects.length > 0 ? t('delete.bodyDefects') : t('delete.body')}
        actions={
          <>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              {t('common:actions.cancel')}
            </Button>
            <Button variant="danger" leadingIcon={Trash2} loading={busy} onClick={() => void confirmDelete()} data-testid="equipment-delete-confirm">
              {t('delete.action')}
            </Button>
          </>
        }
      />
    </PageContainer>
  )
}

/** One tracked date: what, how often, the next due line and its placard, and "Mark done". Tap the text to edit. */
function DueRow({
  row,
  first,
  busy,
  flash,
  formatDate,
  t,
  onMarkDone,
  onEdit,
}: {
  row: DueWithStatus<LsaDue>
  first: boolean
  busy: boolean
  flash: number
  formatDate: (ymd: string) => string
  t: Translate
  onMarkDone: () => void
  onEdit: () => void
}) {
  const { due, status } = row
  const success = useSuccessFlash(flash || null)
  const name = dueName(due, t)
  return (
    <li className={first ? 'list-none' : 'list-none border-t border-divider'} data-testid="due-row" data-due-id={due.id} data-kind={due.kind} data-status={status.status} data-next={status.nextDue ?? ''}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 medium:px-5">
        <button
          type="button"
          onClick={onEdit}
          aria-label={t('ship-equipment:detail.editDate', { label: name })}
          className="-mx-2 min-h-12 min-w-0 flex-1 basis-56 cursor-pointer rounded-button px-2 py-1 text-left transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed"
        >
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-body-lg font-strong text-text">{name}</span>
            <DueStatusChip status={status.status} data-testid="due-status" />
          </span>
          <span className="mt-1 block text-body text-text" data-testid="due-line">
            <Figures text={dueLine(due, status, t, formatDate, true)} />
          </span>
          <span className="block text-label text-text-muted">
            <Figures text={dueScheduleText(due, t)} />
          </span>
        </button>
        <Button
          variant="secondary"
          leadingIcon={Check}
          disabled={busy}
          onClick={onMarkDone}
          successLabel={t('common:actions.done')}
          success={success}
          data-testid="due-mark-done"
        >
          {due.mode === 'expiry' ? t('ship-equipment:detail.markReplaced') : t('ship-equipment:detail.markDone')}
        </Button>
      </div>
    </li>
  )
}

/** In service, out of service or landed for service: a neutral flag that keeps the item off Home and alerts. */
function InServiceCard({ override, itemId, onSaved }: { override: LsaStatusOverride; itemId: string; onSaved: (item: Awaited<ReturnType<typeof setLsaItemStatusOverride>>) => void }) {
  const { t } = useTranslation('ship-equipment')
  const db = useDb()
  const [value, setValue] = useState(override)
  const { status, run, retry } = useImmediateSave('ship.equipment.override')
  return (
    <Card as="section" aria-labelledby="equipment-service-title" className="flex flex-col gap-3" data-testid="equipment-in-service">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id="equipment-service-title" className="text-title font-strong text-text">
            {t('detail.inService')}
          </h3>
          <p className="mt-1 text-body text-text-muted">{t('detail.inServiceHint')}</p>
        </div>
        <AutosaveIndicator status={status} onRetry={retry} />
      </div>
      <PillGroup<LsaStatusOverride>
        labelledBy="equipment-service-title"
        label={t('detail.inService')}
        options={LSA_STATUS_OVERRIDES.map((o) => ({ value: o, label: t(`shipregister:overrides.${o}`) }))}
        value={value}
        onChange={(next) => {
          setValue(next)
          void run(async () => onSaved(await setLsaItemStatusOverride(db, itemId, next)))
        }}
        testId="equipment-override"
      />
    </Card>
  )
}

/** Change the type (rare): the same grouped picker, or a custom name. Tracked dates stay as they are. */
function ChangeTypeSheet({
  open,
  current,
  category,
  onClose,
  onChange,
}: {
  open: boolean
  current: LsaPreset | null
  category: LsaCategory
  onClose: () => void
  onChange: (next: { typeKey: string | null; customType: string | null; category?: LsaCategory }) => void
}) {
  const { t } = useTranslation('ship-equipment')
  const [custom, setCustom] = useState<{ category: LsaCategory; text: string } | null>(null)
  return (
    <Sheet
      open={open}
      onClose={() => {
        setCustom(null)
        onClose()
      }}
      title={t('detail.changeTypeTitle')}
      description={t('detail.changeTypeHint')}
      actions={
        custom ? (
          <>
            <Button variant="ghost" onClick={() => setCustom(null)}>
              {t('common:actions.cancel')}
            </Button>
            <Button variant="primary" leadingIcon={Check} disabled={!custom.text.trim()} onClick={() => onChange({ typeKey: null, customType: custom.text.trim(), category: custom.category })}>
              {t('detail.useCustomType')}
            </Button>
          </>
        ) : undefined
      }
    >
      {custom ? (
        <TextField label={t('create.customType')} hint={t('create.customTypeHint')} value={custom.text} autoComplete="off" onChange={(e) => setCustom({ ...custom, text: e.target.value })} />
      ) : (
        <TypePicker
          initialCategory={current?.category ?? category}
          selectedKey={current?.key ?? null}
          onPick={(p) => onChange({ typeKey: p.key, customType: null })}
          onCustom={(c) => setCustom({ category: c, text: '' })}
        />
      )}
    </Sheet>
  )
}
