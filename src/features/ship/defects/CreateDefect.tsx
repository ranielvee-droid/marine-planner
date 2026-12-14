import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { DetailTitle } from '@/app/shell/pageTitle'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { createDefect } from '@/data/repositories'
import { Button, Card, DateField, PageContainer, SelectField, toast } from '@/design/components'
import { cn } from '@/design/cn'
import { FieldFrame } from '@/design/components/Field'
import { fieldBoxClass } from '@/design/components/styles'
import { Plus } from '@/design/icons'
import type { Defect, Ymd } from '@/domain/types'

export interface CreateDefectProps {
  shipId: string
  today: Ymd
  equipment: readonly { id: string; label: string }[]
  /** `?item=<id>`: the equipment it concerns (from the equipment detail). */
  initialItemId?: string | null
  onCreated: (defect: Defect) => void
  onCancel: () => void
}

const NONE = '__none__'

/** Add a defect by hand: what is wrong, the equipment it concerns (optional), and the date found (today). */
export function CreateDefect({ shipId, today, equipment, initialItemId, onCreated, onCancel }: CreateDefectProps) {
  const { t } = useTranslation('ship-equipment')
  const db = useDb()
  const id = useId()
  const [description, setDescription] = useState('')
  const [itemId, setItemId] = useState<string>(initialItemId && equipment.some((e) => e.id === initialItemId) ? initialItemId : NONE)
  const [openedDate, setOpenedDate] = useState<Ymd | null>(today)
  const [errors, setErrors] = useState<{ description?: string; date?: string }>({})
  const [busy, setBusy] = useState(false)

  const submit = async (): Promise<void> => {
    const next: typeof errors = {}
    if (!description.trim()) next.description = t('defects.descriptionRequired')
    if (!openedDate) next.date = t('defects.openedRequired')
    setErrors(next)
    if (next.description || next.date || !openedDate) return
    setBusy(true)
    try {
      const created = await createDefect(db, { shipId, description: description.trim(), lsaItemId: itemId === NONE ? null : itemId, openedDate })
      void haptics.success()
      toast({ message: t('defects.added'), kind: 'success' })
      onCreated(created)
    } catch (err) {
      reportError(err, { source: 'ship.defect.create' })
      void haptics.error()
      toast({ message: t('defects.saveFailed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <PageContainer className="flex flex-col gap-4 medium:gap-5" data-testid="defect-create">
      <DetailTitle>{t('defects.addTitle')}</DetailTitle>
      <p className="text-body text-text-muted">{t('defects.addBody')}</p>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <Card className="flex flex-col gap-4">
          <FieldFrame id={id} label={t('defects.description')} required hintId={`${id}-hint`} errorId={`${id}-error`} hint={t('defects.descriptionHint')} error={errors.description} className="group/field">
            <div className={cn(fieldBoxClass({ error: Boolean(errors.description) }), 'h-auto! items-stretch!')}>
              <textarea
                id={id}
                rows={3}
                value={description}
                aria-invalid={errors.description ? true : undefined}
                aria-describedby={errors.description ? `${id}-error` : `${id}-hint`}
                onChange={(e) => {
                  setDescription(e.target.value)
                  setErrors((x) => ({ ...x, description: undefined }))
                }}
                className="min-h-24 w-full resize-y bg-transparent night:resize-none px-0 py-3 text-body text-text outline-none"
                data-testid="defect-new-description"
              />
            </div>
          </FieldFrame>
          <SelectField<string>
            label={t('defects.equipment')}
            hint={t('defects.equipmentHint')}
            options={[{ value: NONE, label: t('defects.noEquipment') }, ...equipment.map((e) => ({ value: e.id, label: e.label }))]}
            value={itemId}
            onChange={setItemId}
          />
          <DateField label={t('defects.openedDate')} value={openedDate} today={today} max={today} quick={['today', 'yesterday']} error={errors.date} onChange={setOpenedDate} />
        </Card>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="ghost" onClick={onCancel}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="submit" variant="primary" size="lg" leadingIcon={Plus} loading={busy} data-testid="defect-new-submit">
            {t('defects.add')}
          </Button>
        </div>
      </form>
    </PageContainer>
  )
}
