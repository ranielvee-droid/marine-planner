import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useDb, useRepos } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import type { NextOfKinPatch } from '@/data/repositories'
import { Button, Card, CardHeader, CardTitle, EmptyState, KeyValue, SectionHeader, Tag, toast } from '@/design/components'
import { Flag, Pencil, Plus, Users } from '@/design/icons'
import type { NextOfKin } from '@/domain/types'

import { readEmail, readOptional, readPhone, readRequired } from './fields'
import { RecordSheet, type RecordField } from './RecordSheet'
import { CallLink, ConfirmDelete, NoProfile, SectionPage } from './ui'
import { nextSheetKey, upsertById, useMe } from './useMeData'
import { useLazyRecord } from './useSaveStatus'

type KinKey = 'name' | 'relationship' | 'phone' | 'phoneAlt' | 'email' | 'address'

/** Next of kin (`/me/next-of-kin`): add, edit (autosaved in a sheet) and delete (confirmed). */
export default function NextOfKinScreen() {
  const { t } = useTranslation('me')
  const navigate = useNavigate()
  const db = useDb()
  const repos = useRepos()
  const { data, patch, today, autosaveDelay } = useMe()
  const [editing, setEditing] = useState<{ id: string | null; key: number } | null>(null)
  const [deleting, setDeleting] = useState<NextOfKin | null>(null)
  const [busy, setBusy] = useState(false)
  const person = data.person

  const onSaved = useCallback((kin: NextOfKin) => patch((d) => ({ ...d, kin: upsertById(d.kin, kin) })), [patch])

  if (!person) {
    return (
      <SectionPage testId="me-kin-screen">
        <NoProfile onStart={() => void navigate('/onboarding')} />
      </SectionPage>
    )
  }

  const confirmDelete = async (): Promise<void> => {
    if (!deleting) return
    setBusy(true)
    try {
      await repos.nextOfKin.delete(db, deleting.id)
      // The repository may promote another contact to primary: read the list again.
      const kin = await repos.nextOfKin.list(db, person.id)
      patch((d) => ({ ...d, kin }))
      setDeleting(null)
      void haptics.success()
      toast({ message: t('nextOfKin.deleted'), kind: 'success' })
    } catch (err) {
      reportError(err, { source: 'me.kin' })
      void haptics.error()
      toast({ message: t('delete.failed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const editingRecord = editing?.id ? (data.kin.find((k) => k.id === editing.id) ?? null) : null

  const add = (): void => setEditing({ id: null, key: nextSheetKey() })
  return (
    <SectionPage testId="me-kin-screen" variant="dashboard" className="@container">
      <div className="flex flex-col">
        <SectionHeader
          title={t('nextOfKin.listTitle')}
          description={t('nextOfKin.description')}
          action={
            <Button variant="tonal" leadingIcon={Plus} onClick={add} data-testid="me-kin-add">
              {t('nextOfKin.add')}
            </Button>
          }
        />
        {data.kin.length === 0 ? (
          <Card variant="flat" className="max-w-4xl">
            <EmptyState
              className="py-4"
              icon={Users}
              title={t('nextOfKin.emptyTitle')}
              body={t('nextOfKin.emptyBody')}
              action={
                <Button variant="tonal" leadingIcon={Plus} onClick={add}>
                  {t('nextOfKin.addFirst')}
                </Button>
              }
            />
          </Card>
        ) : (
          // Two columns once the panel is 720 dp wide (final review #1). A container query, not the viewport
          // PageGrid: on a tablet this screen sits in the detail panel beside the sections list; each card is one contact with its own actions.
          <ul className="m-0 list-none p-0 grid grid-cols-1 content-start items-start gap-4 medium:gap-6 [grid-auto-rows:min-content] @min-[720px]:grid-cols-2" data-testid="me-kin-list">
            {data.kin.map((kin) => (
              <li key={kin.id}>
                <KinCard kin={kin} showPrimary={data.kin.length > 1} onEdit={() => setEditing({ id: kin.id, key: nextSheetKey() })} onDelete={() => setDeleting(kin)} />
              </li>
            ))}
          </ul>
        )}
      </div>
      {editing ? (
        <KinSheet
          key={editing.key}
          personId={person.id}
          record={editingRecord}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
          today={today}
          delay={autosaveDelay}
          onDelete={editingRecord ? () => (setEditing(null), setDeleting(editingRecord)) : undefined}
        />
      ) : null}
      <ConfirmDelete
        open={deleting !== null}
        title={t('nextOfKin.deleteTitle', { name: deleting?.name || t('nextOfKin.noName') })}
        body={t('nextOfKin.deleteBody')}
        busy={busy}
        confirmLabel={t('nextOfKin.delete')}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      />
    </SectionPage>
  )
}

function KinCard({ kin, showPrimary, onEdit, onDelete }: { kin: NextOfKin; showPrimary: boolean; onEdit: () => void; onDelete: () => void }) {
  const { t } = useTranslation('me')
  const name = kin.name || t('nextOfKin.noName')
  return (
    <Card as="article" aria-labelledby={`kin-${kin.id}`} className="flex flex-col gap-3" data-testid="me-kin-card">
      <CardHeader trailing={showPrimary && kin.isPrimary ? <Tag icon={Flag} size="sm" label={t('nextOfKin.primary')} /> : undefined}>
        <CardTitle id={`kin-${kin.id}`} as="h3">
          {name}
        </CardTitle>
        {kin.relationship ? <p className="text-body text-text-muted">{kin.relationship}</p> : null}
      </CardHeader>
      <KeyValue
        rows={[
          { label: t('nextOfKin.address'), value: kin.address ?? '' },
          { label: t('nextOfKin.email'), value: kin.email ?? '' },
        ]}
        emptyText={t('notSet')}
      />
      {kin.phone || kin.phoneAlt ? (
        <div className="flex flex-wrap gap-2">
          {kin.phone ? <CallLink phone={kin.phone} label={t('nextOfKin.call', { name, phone: kin.phone })} data-testid="me-kin-call" /> : null}
          {kin.phoneAlt ? <CallLink phone={kin.phoneAlt} label={t('nextOfKin.call', { name, phone: kin.phoneAlt })} /> : null}
        </div>
      ) : (
        <p className="text-body text-text-muted">{t('nextOfKin.noPhone')}</p>
      )}
      {/* Delete on the far side from Edit (craft rule C5). */}
      <div className="flex flex-wrap-reverse items-center justify-between gap-2">
        <Button variant="danger-ghost" className="-ml-4" onClick={onDelete} aria-label={t('delete.named', { name })}>
          {t('nextOfKin.delete')}
        </Button>
        <Button variant="secondary" leadingIcon={Pencil} onClick={onEdit} aria-label={t('edit.named', { name })} data-testid="me-kin-edit">
          {t('nextOfKin.edit')}
        </Button>
      </div>
    </Card>
  )
}

function KinSheet({
  personId,
  record,
  onClose,
  onSaved,
  onDelete,
  today,
  delay,
}: {
  personId: string
  record: NextOfKin | null
  onClose: () => void
  onSaved: (kin: NextOfKin) => void
  onDelete?: () => void
  today: string
  delay?: number
}) {
  const { t } = useTranslation('me')
  const db = useDb()
  const repos = useRepos()
  const create = useCallback((p: NextOfKinPatch) => repos.nextOfKin.create(db, { personId, ...p }), [db, repos, personId])
  const update = useCallback((id: string, p: NextOfKinPatch) => repos.nextOfKin.update(db, id, p), [db, repos])
  const save = useLazyRecord<NextOfKin, NextOfKinPatch>({ record, create, update, onSaved })

  const fields: RecordField<KinKey>[] = [
    { key: 'name', label: t('nextOfKin.name'), required: true, parse: readRequired(200), autoComplete: 'off' },
    { key: 'relationship', label: t('nextOfKin.relationship'), placeholder: t('nextOfKin.relationshipPlaceholder'), parse: readOptional(100) },
    { key: 'phone', label: t('nextOfKin.phone'), hint: t('contact.mobileHint'), parse: readPhone, inputMode: 'tel', numeric: true },
    { key: 'phoneAlt', label: t('nextOfKin.phoneAlt'), parse: readPhone, inputMode: 'tel', numeric: true },
    { key: 'email', label: t('nextOfKin.email'), parse: readEmail, inputMode: 'email', autoCapitalize: 'none' },
    { key: 'address', label: t('nextOfKin.address'), parse: readOptional(1000) },
  ]

  return (
    <RecordSheet<KinKey>
      open
      onClose={onClose}
      title={record ? t('nextOfKin.editTitle') : t('nextOfKin.addTitle')}
      description={t('sheet.autosaves')}
      fields={fields}
      values={record ?? {}}
      save={(p) => save(p as NextOfKinPatch)}
      extraAction={
        onDelete ? (
          <Button variant="danger-ghost" onClick={onDelete}>
            {t('nextOfKin.delete')}
          </Button>
        ) : undefined
      }
      today={today}
      delay={delay}
      source="me.kin"
      testId="me-kin-sheet"
    />
  )
}
