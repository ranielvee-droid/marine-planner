import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, DateField, NumberField, Segmented, SelectField, Sheet, TextField } from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { Check, Trash2 } from '@/design/icons'
import { LSA_DUE_KIND_INFO, getDueKindInfo } from '@/domain/shipPresets'
import type { LsaDue, LsaDueKind, LsaDueMode, LsaServiceLog, Ymd } from '@/domain/types'
import { compareYmd } from '@/domain/ymd'

import { dueName } from '../register/labels'

// ---------------------------------------------------------------------------------------------
// Replaced (fixed-date dues): the one decision is the new expiry date.

export interface ReplaceSheetProps {
  due: LsaDue | null
  today: Ymd
  busy: boolean
  onClose: () => void
  onSave: (newExpiryDate: Ymd) => void
}

/** "Mark done" on a fixed date (flares, a battery): replaced today, with the new expiry date. */
export function ReplaceSheet({ due, today, busy, onClose, onSave }: ReplaceSheetProps) {
  const { t, i18n } = useTranslation('ship-equipment')
  const [date, setDate] = useState<Ymd | null>(null)
  const [error, setError] = useState<string | null>(null)
  const label = due ? dueName(due, (k) => t(k)) : ''
  const submit = (): void => {
    if (!date) return setError(t('replace.required'))
    if (compareYmd(date, today) <= 0) return setError(t('replace.afterToday'))
    onSave(date)
  }
  return (
    <Sheet
      open={due !== null}
      onClose={onClose}
      title={t('replace.title', { label })}
      description={t('replace.body', { date: formatYmdDisplay(today, i18n.language) })}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button variant="primary" leadingIcon={Check} loading={busy} onClick={submit} data-testid="replace-save">
            {t('replace.save')}
          </Button>
        </>
      }
    >
      <div data-testid="replace-date">
        <DateField
          label={t('replace.newExpiry')}
          value={date}
          today={today}
          min={today}
          error={error ?? undefined}
          quick={[
            { label: t('quick.plus1y'), offset: { years: 1 }, from: today },
            { label: t('quick.plus2y'), offset: { years: 2 }, from: today },
            { label: t('quick.plus3y'), offset: { years: 3 }, from: today },
            { label: t('quick.plus4y'), offset: { years: 4 }, from: today },
          ]}
          onChange={(next) => {
            setDate(next)
            setError(null)
          }}
        />
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------------------------------------
// Add or edit a tracked date.

export interface DueDraft {
  kind: LsaDueKind
  customLabel: string | null
  mode: LsaDueMode
  intervalMonths: number | null
  lastDoneDate: Ymd | null
  expiryDate: Ymd | null
  overrideNextDue: Ymd | null
}

export interface DueSheetProps {
  open: boolean
  /** Null: a new tracked date. */
  due: LsaDue | null
  today: Ymd
  busy: boolean
  onClose: () => void
  onSave: (draft: DueDraft) => void
  /** Existing dates only; the sheet asks once more before it removes. */
  onRemove?: () => void
}

/** The tracked date's kind, how it repeats (or its fixed date), and an optional hand-set next due. */
export function DueSheet({ open, due, today, busy, onClose, onSave, onRemove }: DueSheetProps) {
  const { t } = useTranslation('ship-equipment')
  const [draft, setDraft] = useState<DueDraft>(() =>
    due
      ? { kind: due.kind, customLabel: due.customLabel, mode: due.mode, intervalMonths: due.intervalMonths, lastDoneDate: due.lastDoneDate, expiryDate: due.expiryDate, overrideNextDue: due.overrideNextDue }
      : { kind: 'service', customLabel: null, mode: 'interval', intervalMonths: 12, lastDoneDate: null, expiryDate: null, overrideNextDue: null },
  )
  const [months, setMonths] = useState(draft.intervalMonths ? String(draft.intervalMonths) : '')
  const [errors, setErrors] = useState<{ label?: string; months?: string }>({})
  const [confirmRemove, setConfirmRemove] = useState(false)
  const set = (patch: Partial<DueDraft>): void => setDraft((d) => ({ ...d, ...patch }))

  const submit = (): void => {
    const next: typeof errors = {}
    if (draft.kind === 'custom' && !draft.customLabel?.trim()) next.label = t('dueSheet.labelRequired')
    const n = Number(months.trim())
    const interval = draft.mode === 'interval' ? (Number.isInteger(n) && n >= 1 && n <= 240 ? n : null) : draft.intervalMonths
    if (draft.mode === 'interval' && interval === null) next.months = t('dueSheet.monthsInvalid')
    setErrors(next)
    if (next.label || next.months) return
    onSave({ ...draft, customLabel: draft.customLabel?.trim() || null, intervalMonths: interval })
  }

  const kindOptions = LSA_DUE_KIND_INFO.map((k) => ({ value: k.key, label: t(k.labelKey) }))
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={due ? t('dueSheet.editTitle', { label: dueName(due, (k) => t(k)) }) : t('dueSheet.addTitle')}
      actions={
        confirmRemove ? (
          <>
            <Button variant="secondary" onClick={() => setConfirmRemove(false)}>
              {t('common:actions.cancel')}
            </Button>
            <Button variant="danger" leadingIcon={Trash2} loading={busy} onClick={onRemove} data-testid="due-remove-confirm">
              {t('dueSheet.remove')}
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose}>
              {t('common:actions.cancel')}
            </Button>
            <Button variant="primary" leadingIcon={Check} loading={busy} onClick={submit} data-testid="due-save">
              {due ? t('dueSheet.save') : t('dueSheet.add')}
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-4 pb-2" data-testid="due-sheet">
        {confirmRemove ? (
          <p className="text-body text-text" role="alert">
            {t('dueSheet.removeBody')}
          </p>
        ) : null}
        <SelectField<LsaDueKind>
          label={t('dueSheet.kind')}
          options={kindOptions}
          value={draft.kind}
          onChange={(kind) => set({ kind, mode: due ? draft.mode : (getDueKindInfo(kind)?.defaultMode ?? 'interval') })}
        />
        {draft.kind === 'custom' || draft.customLabel ? (
          <TextField
            label={t('dueSheet.label')}
            hint={t('dueSheet.labelHint')}
            value={draft.customLabel ?? ''}
            error={errors.label}
            onChange={(e) => set({ customLabel: e.target.value })}
            data-testid="due-label"
          />
        ) : null}
        <Segmented<LsaDueMode>
          label={t('dueSheet.mode')}
          fullWidth
          options={[
            { value: 'interval', label: t('shipregister:dueModes.interval') },
            { value: 'expiry', label: t('shipregister:dueModes.expiry') },
          ]}
          value={draft.mode}
          onChange={(mode) => set({ mode })}
        />
        {draft.mode === 'interval' ? (
          <>
            <NumberField
              label={t('dueSheet.months')}
              mode="numeric"
              unit={t('dueSheet.monthsUnit')}
              value={months}
              error={errors.months}
              onChange={(e) => setMonths(e.target.value)}
              data-testid="due-months"
            />
            <DateField label={t('dueSheet.lastDone')} value={draft.lastDoneDate} today={today} max={today} clearable onChange={(lastDoneDate) => set({ lastDoneDate })} />
          </>
        ) : (
          <DateField label={t('dueSheet.expiry')} value={draft.expiryDate} today={today} clearable onChange={(expiryDate) => set({ expiryDate })} />
        )}
        <DateField
          label={t('dueSheet.override')}
          hint={t('dueSheet.overrideHint')}
          value={draft.overrideNextDue}
          today={today}
          clearable
          onChange={(overrideNextDue) => set({ overrideNextDue })}
        />
        {due && onRemove && !confirmRemove ? (
          <div className="border-t border-divider pt-3">
            <Button variant="danger-ghost" leadingIcon={Trash2} onClick={() => setConfirmRemove(true)} className="-ml-3" data-testid="due-remove">
              {t('dueSheet.remove')}
            </Button>
          </div>
        ) : null}
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------------------------------------
// Correct a "Mark done" afterwards.

export interface LogSheetProps {
  entry: LsaServiceLog | null
  /** The due the entry belongs to (for the label and the new expiry on fixed dates). */
  due: LsaDue | null
  /** The entry is the due's latest: its corrections move the due too. */
  latest: boolean
  today: Ymd
  busy: boolean
  onClose: () => void
  onSave: (patch: { doneDate: Ymd; doneBy: string | null; note: string | null; newExpiryDate?: Ymd }) => void
  onDelete: () => void
}

/** The service-log entry: date done, who and a note; on the latest fixed-date entry, the new expiry. */
export function LogSheet({ entry, due, latest, today, busy, onClose, onSave, onDelete }: LogSheetProps) {
  const { t } = useTranslation('ship-equipment')
  const [doneDate, setDoneDate] = useState<Ymd | null>(entry?.doneDate ?? today)
  const [by, setBy] = useState(entry?.doneBy ?? '')
  const [note, setNote] = useState(entry?.note ?? '')
  const [expiry, setExpiry] = useState<Ymd | null>(entry?.nextDueAfter ?? null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const fixed = latest && due?.mode === 'expiry'
  const label = entry ? dueName({ kind: entry.kind, customLabel: due?.customLabel ?? null }, (k) => t(k)) : ''
  const submit = (): void => {
    if (!doneDate) return
    onSave({ doneDate, doneBy: by.trim() || null, note: note.trim() || null, ...(fixed && expiry ? { newExpiryDate: expiry } : {}) })
  }
  return (
    <Sheet
      open={entry !== null}
      onClose={onClose}
      title={t('logSheet.title', { label })}
      description={latest ? t('logSheet.latestHint') : t('logSheet.olderHint')}
      actions={
        confirmDelete ? (
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              {t('common:actions.cancel')}
            </Button>
            <Button variant="danger" leadingIcon={Trash2} loading={busy} onClick={onDelete} data-testid="log-delete-confirm">
              {t('logSheet.delete')}
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose}>
              {t('common:actions.cancel')}
            </Button>
            <Button variant="primary" leadingIcon={Check} loading={busy} onClick={submit} data-testid="log-save">
              {t('logSheet.save')}
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-4 pb-2" data-testid="log-sheet">
        {confirmDelete ? (
          <p className="text-body text-text" role="alert">
            {t('logSheet.deleteBody')}
          </p>
        ) : null}
        <div data-testid="log-date">
          <DateField label={t('logSheet.doneDate')} value={doneDate} today={today} max={today} quick={['today', 'yesterday']} onChange={setDoneDate} />
        </div>
        <TextField label={t('logSheet.by')} value={by} autoComplete="off" onChange={(e) => setBy(e.target.value)} />
        <TextField label={t('logSheet.note')} value={note} autoComplete="off" onChange={(e) => setNote(e.target.value)} />
        {fixed ? <DateField label={t('replace.newExpiry')} value={expiry} today={today} onChange={setExpiry} /> : null}
        {confirmDelete ? null : (
          <div className="border-t border-divider pt-3">
            <Button variant="danger-ghost" leadingIcon={Trash2} onClick={() => setConfirmDelete(true)} className="-ml-3" data-testid="log-delete">
              {t('logSheet.delete')}
            </Button>
          </div>
        )}
      </div>
    </Sheet>
  )
}
