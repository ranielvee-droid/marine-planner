import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, DateField, Dialog } from '@/design/components'
import { LogOut } from '@/design/icons'
import type { ShipAssignment, Ymd } from '@/domain/types'

import { readDateNotBefore } from './shipForm'

export interface SignOffDialogProps {
  open: boolean
  shipName: string
  assignment: ShipAssignment
  /** Ship's date, the default sign-off date. */
  today: Ymd
  busy: boolean
  onCancel: () => void
  onConfirm: (date: Ymd) => void
}

/** Confirms the sign-off and asks for the actual date (typing is possible in the date sheet). */
export function SignOffDialog({ open, shipName, assignment, today, busy, onCancel, onConfirm }: SignOffDialogProps) {
  const { t } = useTranslation('ship')
  const [date, setDate] = useState(today)
  const [error, setError] = useState<string | null>(null)
  const read = readDateNotBefore(assignment.signOnDate, 'signOffBeforeSignOn')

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
      <div data-testid="ship-sign-off-date">
        <DateField
          label={t('signOff.date')}
          value={date}
          today={today}
          quick={['today', 'yesterday']}
          min={assignment.signOnDate ?? undefined}
          error={error ?? undefined}
          onChange={(next) => {
            setDate(next ?? today)
            setError(null)
          }}
        />
      </div>
    </Dialog>
  )
}
