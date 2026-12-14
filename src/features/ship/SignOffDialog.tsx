import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Dialog, TextField } from '@/design/components'
import { LogOut } from '@/design/icons'
import type { ShipAssignment, Ymd } from '@/domain/types'
import { formatYmdDisplay as formatYmd } from '@/design/dates'

import { readDateNotBefore } from './shipForm'

export interface SignOffDialogProps {
  open: boolean
  shipName: string
  assignment: ShipAssignment
  /** Ship's date, the default sign-off date. */
  today: Ymd
  language: string
  busy: boolean
  onCancel: () => void
  onConfirm: (date: Ymd) => void
}

/** Confirms the sign-off and asks for the actual date (typing is always allowed). */
export function SignOffDialog({ open, shipName, assignment, today, language, busy, onCancel, onConfirm }: SignOffDialogProps) {
  const { t } = useTranslation('ship')
  const [date, setDate] = useState(today)
  const [error, setError] = useState<string | null>(null)
  const read = readDateNotBefore(assignment.signOnDate, 'signOffBeforeSignOn')
  const reading = read(date)

  const confirm = (): void => {
    const r = read(date)
    if (!r.ok || r.value === null) {
      setError(t(`errors.${r.ok ? 'date' : r.error}`))
      return
    }
    onConfirm(r.value)
  }

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      role="alertdialog"
      title={t('signOff.title', { ship: shipName })}
      description={t('signOff.body')}
      actions={
        <>
          <Button variant="secondary" onClick={onCancel}>
            {t('signOff.cancel')}
          </Button>
          <Button variant="primary" leadingIcon={LogOut} loading={busy} onClick={confirm} data-testid="ship-sign-off-confirm">
            {t('signOff.confirm')}
          </Button>
        </>
      }
    >
      <TextField
        label={t('signOff.date')}
        value={date}
        numeric
        inputMode="numeric"
        placeholder={t('datePlaceholder')}
        autoComplete="off"
        hint={reading.ok && reading.value ? t('dateReads', { date: formatYmd(reading.value, language) }) : t('dateHint')}
        error={error ?? undefined}
        onChange={(event) => {
          setDate(event.target.value)
          setError(null)
        }}
        data-testid="ship-sign-off-date"
      />
    </Dialog>
  )
}
