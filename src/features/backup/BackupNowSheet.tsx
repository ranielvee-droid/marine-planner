import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, InlineNotice, ProgressBar, Sheet } from '@/design/components'
import { PROGRESS_DELAY_MS, useDelayedFlag } from '@/design/motionHooks'
import { CircleAlert, CircleCheck, ICON_SIZES, ICON_STROKE, Info, Save } from '@/design/icons'

import { passwordProblem, passwordStrength, type PasswordStrength } from './backupModel'
import { PasswordField } from './PasswordField'

export interface BackupNowSheetProps {
  open: boolean
  busy: boolean
  /** i18n key of the last failure, shown in the sheet until the next attempt. */
  errorKey: string | null
  onCancel: () => void
  onSubmit: (password: string | undefined) => void
}

const STRENGTH_ICON = { weak: CircleAlert, fair: Info, strong: CircleCheck } as const
const STRENGTH_CLASS = { weak: 'text-status-due-fg', fair: 'text-text-muted', strong: 'text-status-ok-fg' } as const

/** "Back up now": optional password (strength hint + repeat), progress while writing. */
export function BackupNowSheet({ open, busy, errorKey, onCancel, onSubmit }: BackupNowSheetProps) {
  const { t } = useTranslation('backup')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [checked, setChecked] = useState(false)
  const problem = passwordProblem(password, confirm)
  const strength = passwordStrength(password)
  // Doherty threshold (craft rules F17): the busy button answers at once; the progress bar only
  // appears if writing the backup takes longer than a second.
  const showProgress = useDelayedFlag(busy, PROGRESS_DELAY_MS)

  const submit = (event?: FormEvent): void => {
    event?.preventDefault()
    if (busy) return
    setChecked(true)
    if (problem) return
    onSubmit(password.length > 0 ? password : undefined)
  }

  return (
    <Sheet
      open={open}
      onClose={() => {
        if (!busy) onCancel()
      }}
      title={t('now.title')}
      description={t('now.description')}
      dismissOnScrim={!busy}
      actions={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            {t('now.cancel')}
          </Button>
          <Button variant="primary" leadingIcon={Save} loading={busy} busyLabel={t('now.backingUp')} onClick={() => submit()} data-testid="backup-now-submit">
            {t('now.start')}
          </Button>
        </>
      }
    >
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate data-testid="backup-now-sheet">
        <PasswordField
          label={t('now.passwordLabel')}
          hint={t('now.passwordHint')}
          value={password}
          disabled={busy}
          onChange={(e) => setPassword(e.target.value)}
          data-testid="backup-password"
          error={checked && problem === 'tooShort' ? t('now.tooShort') : undefined}
        />
        {strength !== 'empty' ? <StrengthHint strength={strength} /> : null}
        {password.length > 0 ? (
          <>
            <PasswordField
              label={t('now.confirmLabel')}
              value={confirm}
              disabled={busy}
              onChange={(e) => setConfirm(e.target.value)}
              data-testid="backup-password-confirm"
              error={checked && problem === 'mismatch' ? t('now.mismatch') : undefined}
            />
            <InlineNotice kind="warning">{t('now.forgetWarning')}</InlineNotice>
          </>
        ) : null}
        {showProgress ? (
          <div className="flex flex-col gap-2" data-testid="backup-now-progress">
            <p className="text-label font-strong text-text">{t('now.working')}</p>
            <ProgressBar label={t('now.working')} valueText={t('now.workingValue')} />
          </div>
        ) : null}
        {errorKey && !busy ? (
          <InlineNotice kind="error" title={t('now.failed')}>
            {t(errorKey)}
          </InlineNotice>
        ) : null}
        {/* Enter in a field submits. */}
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
    </Sheet>
  )
}

function StrengthHint({ strength }: { strength: Exclude<PasswordStrength, 'empty'> }) {
  const { t } = useTranslation('backup')
  const Icon = STRENGTH_ICON[strength]
  return (
    <p className={`-mt-2 flex items-start gap-2 text-label font-strong ${STRENGTH_CLASS[strength]}`} data-testid="password-strength" data-strength={strength}>
      <Icon aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0" />
      <span>{t(`now.strength.${strength}`)}</span>
    </p>
  )
}
