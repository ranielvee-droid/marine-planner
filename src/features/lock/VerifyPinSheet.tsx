import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Sheet } from '@/design/components'

import { VerifyMessage } from './PinMessage'
import { PinPanel } from './PinPanel'
import { usePinVerify } from './usePinVerify'

export interface VerifyPinSheetProps {
  open: boolean
  title: string
  body?: ReactNode
  onVerified: () => void
  onClose: () => void
  confirmLabel?: string
}

function VerifyBody({ body, onVerified, onClose, confirmLabel }: Omit<VerifyPinSheetProps, 'open' | 'title'>) {
  const { t } = useTranslation('lock')
  const entry = usePinVerify({ onVerified })
  return (
    <PinPanel
      data-testid="verify-pin"
      layout="sheet"
      body={body}
      pin={entry.pin}
      error={entry.phase === 'wrong'}
      message={<VerifyMessage phase={entry.phase} attemptsLeft={entry.attemptsLeft} remainingSeconds={entry.remainingSeconds} />}
      shakeKey={entry.shakeKey}
      onDigit={entry.append}
      onBackspace={entry.backspace}
      onSubmit={() => void entry.submit()}
      submitLabel={confirmLabel ?? t('verify.confirm')}
      submitting={entry.phase === 'checking'}
      disabled={entry.phase === 'cooldown'}
      footer={
        <Button variant="ghost" fullWidth onClick={onClose}>
          {t('common:actions.cancel')}
        </Button>
      }
    />
  )
}

/** "Enter your PIN to …" confirmation in a Sheet; shares the app-wide attempt guard. */
export function VerifyPinSheet({ open, title, ...rest }: VerifyPinSheetProps) {
  return (
    <Sheet open={open} onClose={rest.onClose} title={title}>
      {open ? <VerifyBody {...rest} /> : null}
    </Sheet>
  )
}
