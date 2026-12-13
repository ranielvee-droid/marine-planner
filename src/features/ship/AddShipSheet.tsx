import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, NumberField, Sheet, TextField } from '@/design/components'
import { Plus } from '@/design/icons'
import type { Ymd } from '@/domain/types'
import { formatYmd } from '@/lib/dates'

import type { NewShipInput } from './shipActions'
import { readDate, readImo, readMonths, readName, readRank } from './shipForm'

export interface AddShipSheetProps {
  open: boolean
  defaultRank: string
  today: Ymd
  language: string
  busy: boolean
  onCancel: () => void
  onSubmit: (input: Omit<NewShipInput, 'personId'>) => void
}

type Field = 'name' | 'imo' | 'rank' | 'signOn' | 'months'

/** Small sheet: a new ship and a current contract on it. */
export function AddShipSheet({ open, defaultRank, today, language, busy, onCancel, onSubmit }: AddShipSheetProps) {
  const { t } = useTranslation('ship')
  const [values, setValues] = useState<Record<Field, string>>({ name: '', imo: '', rank: defaultRank, signOn: today, months: '' })
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})

  const set = (field: Field) => (event: { target: { value: string } }) => {
    setValues((v) => ({ ...v, [field]: event.target.value }))
    setErrors((e) => ({ ...e, [field]: undefined }))
  }

  const submit = (): void => {
    const name = readName(values.name)
    const imo = readImo(values.imo)
    const rank = readRank(values.rank)
    const signOn = readDate(values.signOn)
    const months = readMonths(values.months)
    const next: Partial<Record<Field, string>> = {}
    if (!name.ok) next.name = t(`errors.${name.error}`)
    if (!imo.ok) next.imo = t(`errors.${imo.error}`)
    if (!rank.ok) next.rank = t(`errors.${rank.error}`)
    if (!signOn.ok) next.signOn = t(`errors.${signOn.error}`)
    if (!months.ok) next.months = t(`errors.${months.error}`)
    setErrors(next)
    if (!name.ok || !imo.ok || !rank.ok || !signOn.ok || !months.ok) return
    onSubmit({ name: name.value, imo: imo.value, rank: rank.value, signOnDate: signOn.value, contractMonths: months.value })
  }

  const signOnRead = readDate(values.signOn)

  return (
    <Sheet
      open={open}
      onClose={onCancel}
      title={t('add.title')}
      description={t('add.description')}
      actions={
        <>
          <Button variant="ghost" onClick={onCancel}>
            {t('add.cancel')}
          </Button>
          <Button variant="primary" leadingIcon={Plus} loading={busy} onClick={submit} data-testid="ship-add-submit">
            {t('add.submit')}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <TextField label={t('particulars.name')} required autoComplete="off" value={values.name} onChange={set('name')} error={errors.name} data-testid="ship-add-name" />
        <TextField
          label={t('particulars.imo')}
          hint={t('particulars.imoHint')}
          numeric
          inputMode="numeric"
          autoComplete="off"
          value={values.imo}
          onChange={set('imo')}
          error={errors.imo}
          data-testid="ship-add-imo"
        />
        <TextField label={t('assignment.rank')} autoComplete="off" value={values.rank} onChange={set('rank')} error={errors.rank} />
        <TextField
          label={t('assignment.signOn')}
          numeric
          inputMode="numeric"
          placeholder="YYYY-MM-DD"
          autoComplete="off"
          hint={signOnRead.ok && signOnRead.value ? t('dateReads', { date: formatYmd(signOnRead.value, language) }) : t('dateHint')}
          value={values.signOn}
          onChange={set('signOn')}
          error={errors.signOn}
          data-testid="ship-add-signon"
        />
        <NumberField label={t('assignment.months')} mode="numeric" unit={t('assignment.monthsUnit')} value={values.months} onChange={set('months')} error={errors.months} />
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
    </Sheet>
  )
}
