import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useDb, useRepos } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import type { BankAccountPatch } from '@/data/repositories'
import { Button, Card, CardHeader, CardTitle, EmptyState, InlineNotice, KeyValue, MaskedValue, SectionHeader, Tag, toast } from '@/design/components'
import { Banknote, Flag, Pencil, Plus } from '@/design/icons'
import type { BankAccount } from '@/domain/types'

import { readAccountNumber, readOptional, readRequired, readSwift } from './fields'
import { RecordSheet, type RecordField } from './RecordSheet'
import { ConfirmDelete, NoProfile, SectionPage } from './ui'
import { nextSheetKey, upsertById, useMe } from './useMeData'
import { useLazyRecord } from './useSaveStatus'

type BankKey = 'bankName' | 'accountName' | 'accountNumber' | 'branch' | 'swift' | 'allotmentNotes'

/**
 * Bank and allotment (`/me/bank`). Account numbers are always masked to the last 4 in the list
 * (MaskedValue: tap to reveal, masks itself again). The full number appears in a field only while
 * the account is being edited in the sheet, which says where the details are kept. The number is
 * never logged and never written anywhere but the database.
 */
export default function BankScreen() {
  const { t } = useTranslation('me')
  const navigate = useNavigate()
  const db = useDb()
  const repos = useRepos()
  const { data, patch, today, autosaveDelay } = useMe()
  const [editing, setEditing] = useState<{ id: string | null; key: number } | null>(null)
  const [deleting, setDeleting] = useState<BankAccount | null>(null)
  const [busy, setBusy] = useState(false)
  const person = data.person

  const onSaved = useCallback((account: BankAccount) => patch((d) => ({ ...d, bank: upsertById(d.bank, account) })), [patch])

  if (!person) {
    return (
      <SectionPage testId="me-bank-screen">
        <NoProfile onStart={() => void navigate('/onboarding')} />
      </SectionPage>
    )
  }

  const confirmDelete = async (): Promise<void> => {
    if (!deleting) return
    setBusy(true)
    try {
      await repos.bankAccounts.delete(db, deleting.id)
      const bank = await repos.bankAccounts.list(db, person.id)
      patch((d) => ({ ...d, bank }))
      setDeleting(null)
      void haptics.success()
      toast({ message: t('bank.deleted'), kind: 'success' })
    } catch (err) {
      reportError(err, { source: 'me.bank' })
      void haptics.error()
      toast({ message: t('delete.failed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const editingRecord = editing?.id ? (data.bank.find((b) => b.id === editing.id) ?? null) : null

  const add = (): void => setEditing({ id: null, key: nextSheetKey() })
  return (
    <SectionPage testId="me-bank-screen" variant="dashboard" className="@container">
      <div className="flex flex-col">
        <SectionHeader
          title={t('bank.listTitle')}
          description={t('bank.description')}
          action={
            <Button variant="tonal" leadingIcon={Plus} onClick={add} data-testid="me-bank-add">
              {t('bank.add')}
            </Button>
          }
        />
        {data.bank.length === 0 ? (
          <Card variant="flat" className="max-w-4xl">
            <EmptyState
              className="py-4"
              icon={Banknote}
              title={t('bank.emptyTitle')}
              body={t('bank.emptyBody')}
              action={
                <Button variant="tonal" leadingIcon={Plus} onClick={add}>
                  {t('bank.addFirst')}
                </Button>
              }
            />
          </Card>
        ) : (
          // Two columns once the panel is 720 dp wide (final review #1). A container query, not the viewport
          // PageGrid: on a tablet this screen sits in the detail panel beside the sections list; each card is one account with its own actions.
          <ul className="m-0 list-none p-0 grid grid-cols-1 content-start items-start gap-4 medium:gap-6 [grid-auto-rows:min-content] @min-[720px]:grid-cols-2" data-testid="me-bank-list">
            {data.bank.map((account) => {
              const name = account.bankName || t('bank.noName')
              return (
                <li key={account.id}>
                  <Card as="article" aria-labelledby={`bank-${account.id}`} className="flex flex-col gap-3" data-testid="me-bank-card">
                    <CardHeader trailing={data.bank.length > 1 && account.isPrimary ? <Tag icon={Flag} size="sm" label={t('bank.primary')} /> : undefined}>
                      <CardTitle id={`bank-${account.id}`} as="h3">
                        {name}
                      </CardTitle>
                      {account.accountName ? <p className="text-body text-text-muted">{account.accountName}</p> : null}
                    </CardHeader>
                    <div className="flex max-w-md flex-col gap-1">
                      <span className="text-label font-strong text-text-muted">{t('bank.accountNumber')}</span>
                      <MaskedValue value={account.accountNumber} label={t('bank.accountNumber')} data-testid="me-bank-number" />
                    </div>
                    <KeyValue
                      rows={[
                        { label: t('bank.branch'), value: account.branch ?? '' },
                        { label: t('bank.swift'), value: account.swift ?? '', numeric: true },
                        { label: t('bank.allotment'), value: account.allotmentNotes ?? '' },
                      ]}
                      emptyText={t('notSet')}
                    />
                    {/* Delete on the far side from Edit (craft rule C5). */}
                    <div className="flex flex-wrap-reverse items-center justify-between gap-2">
                      <Button variant="danger-ghost" className="-ml-4" onClick={() => setDeleting(account)} aria-label={t('delete.named', { name })}>
                        {t('bank.delete')}
                      </Button>
                      <Button variant="secondary" leadingIcon={Pencil} onClick={() => setEditing({ id: account.id, key: nextSheetKey() })} aria-label={t('edit.named', { name })} data-testid="me-bank-edit">
                        {t('bank.edit')}
                      </Button>
                    </div>
                  </Card>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <InlineNotice kind="info" className="max-w-4xl">
        {t('bank.storage')}
      </InlineNotice>
      {editing ? (
        <BankSheet
          key={editing.key}
          personId={person.id}
          record={editingRecord}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
          onDelete={editingRecord ? () => (setEditing(null), setDeleting(editingRecord)) : undefined}
          today={today}
          delay={autosaveDelay}
        />
      ) : null}
      <ConfirmDelete
        open={deleting !== null}
        title={t('bank.deleteTitle', { name: deleting?.bankName || t('bank.noName') })}
        body={t('bank.deleteBody')}
        busy={busy}
        confirmLabel={t('bank.delete')}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      />
    </SectionPage>
  )
}

function BankSheet({
  personId,
  record,
  onClose,
  onSaved,
  onDelete,
  today,
  delay,
}: {
  personId: string
  record: BankAccount | null
  onClose: () => void
  onSaved: (account: BankAccount) => void
  onDelete?: () => void
  today: string
  delay?: number
}) {
  const { t } = useTranslation('me')
  const db = useDb()
  const repos = useRepos()
  const create = useCallback((p: BankAccountPatch) => repos.bankAccounts.create(db, { personId, ...p }), [db, repos, personId])
  const update = useCallback((id: string, p: BankAccountPatch) => repos.bankAccounts.update(db, id, p), [db, repos])
  const save = useLazyRecord<BankAccount, BankAccountPatch>({ record, create, update, onSaved })

  const fields: RecordField<BankKey>[] = [
    { key: 'bankName', label: t('bank.bankName'), required: true, parse: readRequired(200) },
    { key: 'accountName', label: t('bank.accountName'), parse: readOptional(200) },
    { key: 'accountNumber', label: t('bank.accountNumber'), hint: t('bank.accountNumberHint'), parse: readAccountNumber, numeric: true, autoCapitalize: 'characters' },
    { key: 'branch', label: t('bank.branch'), parse: readOptional(200) },
    { key: 'swift', label: t('bank.swift'), hint: t('bank.swiftHint'), parse: readSwift, numeric: true, autoCapitalize: 'characters' },
    { key: 'allotmentNotes', label: t('bank.allotment'), placeholder: t('bank.allotmentPlaceholder'), parse: readOptional(4000) },
  ]

  return (
    <RecordSheet<BankKey>
      open
      onClose={onClose}
      title={record ? t('bank.editTitle') : t('bank.addTitle')}
      description={t('sheet.autosaves')}
      notice={
        <InlineNotice kind="caution" compact data-testid="me-bank-warning">
          {t('bank.sheetWarning')}
        </InlineNotice>
      }
      fields={fields}
      values={record ?? {}}
      save={(p) => save(p as BankAccountPatch)}
      extraAction={
        onDelete ? (
          <Button variant="danger-ghost" onClick={onDelete}>
            {t('bank.delete')}
          </Button>
        ) : undefined
      }
      today={today}
      delay={delay}
      source="me.bank"
      testId="me-bank-sheet"
    />
  )
}
