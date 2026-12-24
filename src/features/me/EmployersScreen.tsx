import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useDb, useRepos } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import type { EmployerPatch } from '@/data/repositories'
import { Button, Card, CardHeader, CardTitle, KeyValue, ListGroup, ListItem, SectionHeader, toast } from '@/design/components'
import { Building2, Pencil, Plus } from '@/design/icons'
import type { Employer, EmployerKind } from '@/domain/types'

import { readEmail, readOptional, readPhone, readRequired } from './fields'
import { RecordSheet, type RecordField } from './RecordSheet'
import { CallLink, ConfirmDelete, NoProfile, SectionIntro, SectionPage } from './ui'
import { nextSheetKey, upsertById, useMe } from './useMeData'
import { useLazyRecord } from './useSaveStatus'

type EmployerKey = 'name' | 'contactPerson' | 'phone' | 'email' | 'address' | 'notes'

const KINDS: readonly EmployerKind[] = ['agency', 'principal']

/**
 * Employers (`/me/employers`): the manning agency and the principal / company as two slots. Several
 * of a kind may be kept (history); the newest is the current one, the others are listed as earlier.
 */
export default function EmployersScreen() {
  const { t } = useTranslation('me')
  const navigate = useNavigate()
  const db = useDb()
  const repos = useRepos()
  const { data, patch, today, autosaveDelay } = useMe()
  const [editing, setEditing] = useState<{ id: string | null; kind: EmployerKind; key: number } | null>(null)
  const [deleting, setDeleting] = useState<Employer | null>(null)
  const [busy, setBusy] = useState(false)
  const person = data.person

  const onSaved = useCallback((employer: Employer) => patch((d) => ({ ...d, employers: upsertById(d.employers, employer) })), [patch])

  if (!person) {
    return (
      <SectionPage testId="me-employers-screen">
        <NoProfile onStart={() => void navigate('/onboarding')} />
      </SectionPage>
    )
  }

  const confirmDelete = async (): Promise<void> => {
    if (!deleting) return
    setBusy(true)
    try {
      await repos.employers.delete(db, deleting.id)
      patch((d) => ({ ...d, employers: d.employers.filter((e) => e.id !== deleting.id) }))
      setDeleting(null)
      void haptics.success()
      toast({ message: t('employers.deleted'), kind: 'success' })
    } catch (err) {
      reportError(err, { source: 'me.employers' })
      void haptics.error()
      toast({ message: t('delete.failed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  // Newest first within a kind (repository order); a record added in this session goes first too.
  const ofKind = (kind: EmployerKind): Employer[] =>
    data.employers.filter((e) => e.kind === kind).sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))
  const editingRecord = editing?.id ? (data.employers.find((e) => e.id === editing.id) ?? null) : null

  return (
    <SectionPage testId="me-employers-screen" variant="dashboard" className="@container">
      <SectionIntro description={t('employers.description')} />
      {/* The two slots side by side once the panel is 720 dp wide (final review #1): a container query,
          because on tablets this screen sits in the detail panel beside the sections list. */}
      <div className="grid grid-cols-1 items-start gap-x-6 gap-y-6 @min-[720px]:grid-cols-2">
        {KINDS.map((kind) => {
          const list = ofKind(kind)
          const current = list[0] ?? null
          const earlier = list.slice(1)
          const kindLabel = t(`employers.${kind}`)
          const name = current ? current.name || t('employers.noName') : ''
          return (
            <section key={kind} aria-labelledby={`me-employer-${kind}`} className="flex min-w-0 flex-col" data-testid={`me-employer-${kind}`}>
              <SectionHeader
                title={<span id={`me-employer-${kind}`}>{kindLabel}</span>}
                description={t(`employers.${kind}Hint`)}
                action={
                  <Button variant="tonal" leadingIcon={Plus} onClick={() => setEditing({ id: null, kind, key: nextSheetKey() })} data-testid={`me-employer-${kind}-add`}>
                    {t(`employers.${kind}Add`)}
                  </Button>
                }
              />
              {/* An empty slot is a flat note under its header (the Add button is in the header). */}
              <Card as="article" variant={current ? 'raised' : 'flat'} aria-label={current ? name : undefined} className="flex flex-col gap-3">
                {current ? (
                  <>
                    <CardHeader>
                      <CardTitle as="h3" className="break-words">
                        {name}
                      </CardTitle>
                    </CardHeader>
                    <KeyValue
                      rows={[
                        { label: t('employers.contactPerson'), value: current.contactPerson ?? '' },
                        { label: t('employers.email'), value: current.email ?? '' },
                        { label: t('employers.address'), value: current.address ?? '' },
                      ]}
                      emptyText={t('notSet')}
                    />
                    {current.phone ? (
                      <div>
                        <CallLink phone={current.phone} label={t('employers.call', { name: current.name || kindLabel, phone: current.phone })} />
                      </div>
                    ) : null}
                    {/* Delete on the far side from Edit (craft rule C5). */}
                    <div className="flex flex-wrap-reverse items-center justify-between gap-2">
                      <Button variant="danger-ghost" className="-ml-4" onClick={() => setDeleting(current)} aria-label={t('delete.named', { name })}>
                        {t('employers.delete')}
                      </Button>
                      <Button
                        variant="secondary"
                        leadingIcon={Pencil}
                        onClick={() => setEditing({ id: current.id, kind, key: nextSheetKey() })}
                        aria-label={t('edit.named', { name })}
                        data-testid={`me-employer-${kind}-edit`}
                      >
                        {t('employers.edit')}
                      </Button>
                    </div>
                    {earlier.length > 0 ? (
                      <div className="flex flex-col gap-1 border-t border-divider pt-3">
                        <h4 className="text-label font-strong text-text-muted">{t('employers.earlier')}</h4>
                        <ListGroup variant="plain" label={t('employers.earlier')}>
                          {earlier.map((e) => (
                            <ListItem
                              key={e.id}
                              leadingIcon={Building2}
                              title={e.name || t('employers.noName')}
                              supporting={e.contactPerson ?? undefined}
                              chevron
                              onSelect={() => setEditing({ id: e.id, kind, key: nextSheetKey() })}
                            />
                          ))}
                        </ListGroup>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <p className="text-body text-text-muted">{t(`employers.${kind}Empty`)}</p>
                )}
              </Card>
            </section>
          )
        })}
      </div>
      {editing ? (
        <EmployerSheet
          key={editing.key}
          personId={person.id}
          kind={editing.kind}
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
        title={t('employers.deleteTitle', { name: deleting?.name || t('employers.noName') })}
        body={t('employers.deleteBody')}
        busy={busy}
        confirmLabel={t('employers.delete')}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      />
    </SectionPage>
  )
}

function EmployerSheet({
  personId,
  kind,
  record,
  onClose,
  onSaved,
  onDelete,
  today,
  delay,
}: {
  personId: string
  kind: EmployerKind
  record: Employer | null
  onClose: () => void
  onSaved: (employer: Employer) => void
  onDelete?: () => void
  today: string
  delay?: number
}) {
  const { t } = useTranslation('me')
  const db = useDb()
  const repos = useRepos()
  const create = useCallback((p: EmployerPatch) => repos.employers.create(db, { personId, kind, ...p }), [db, repos, personId, kind])
  const update = useCallback((id: string, p: EmployerPatch) => repos.employers.update(db, id, p), [db, repos])
  const save = useLazyRecord<Employer, EmployerPatch>({ record, create, update, onSaved })

  const fields: RecordField<EmployerKey>[] = [
    { key: 'name', label: t('employers.name'), required: true, parse: readRequired(200) },
    { key: 'contactPerson', label: t('employers.contactPerson'), parse: readOptional(200) },
    { key: 'phone', label: t('employers.phone'), parse: readPhone, inputMode: 'tel', numeric: true },
    { key: 'email', label: t('employers.email'), parse: readEmail, inputMode: 'email', autoCapitalize: 'none' },
    { key: 'address', label: t('employers.address'), parse: readOptional(1000) },
    { key: 'notes', label: t('employers.notes'), parse: readOptional(4000) },
  ]

  const kindLabel = t(`employers.${kind}`)
  return (
    <RecordSheet<EmployerKey>
      open
      onClose={onClose}
      title={record ? t('employers.editTitle', { kind: kindLabel }) : t('employers.addTitle', { kind: kindLabel })}
      description={t('sheet.autosaves')}
      fields={fields}
      values={record ?? {}}
      save={(p) => save(p as EmployerPatch)}
      extraAction={
        onDelete ? (
          <Button variant="danger-ghost" onClick={onDelete}>
            {t('employers.delete')}
          </Button>
        ) : undefined
      }
      today={today}
      delay={delay}
      source="me.employers"
      testId="me-employer-sheet"
    />
  )
}
