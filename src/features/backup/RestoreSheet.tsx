import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, InlineNotice, ProgressBar, Sheet } from '@/design/components'
import { PROGRESS_DELAY_MS, useDelayedFlag } from '@/design/motionHooks'
import { FileText, KeyRound, RotateCcw, TriangleAlert } from '@/design/icons'

import { BackupPreview } from './BackupPreview'
import type { TimePrefs } from './backupModel'
import { PasswordField } from './PasswordField'
import type { RestoreFlow } from './useRestoreFlow'

export interface RestoreSheetProps {
  flow: RestoreFlow
  time: TimePrefs
  language: string
  onReload: () => void
}

/** One sheet for the whole restore: checking, password, preview + confirm, progress, failure. */
export function RestoreSheet({ flow, time, language, onReload }: RestoreSheetProps) {
  const { t } = useTranslation('backup')
  const { state } = flow
  const open = state.step === 'inspecting' || state.step === 'password' || state.step === 'preview' || state.step === 'restoring' || state.step === 'failed'
  const busy = state.step === 'restoring' || state.step === 'inspecting'

  let actions: ReactNode = null
  let body: ReactNode = null

  if (state.step === 'inspecting') {
    body = <Working label={t('restore.checking')} value={t('restore.checkingValue')} testId="restore-checking" />
  } else if (state.step === 'password') {
    body = <PasswordStep key={state.file.fileName} errorKey={state.errorKey} onUnlock={(pw) => void flow.unlock(pw)} onCancel={flow.cancel} />
  } else if (state.step === 'preview' || state.step === 'restoring') {
    const restoring = state.step === 'restoring'
    const canRestore = state.result.integrity.ok
    body = (
      <div className="flex flex-col gap-4">
        <BackupPreview
          result={state.result}
          fileName={state.file.fileName}
          time={time}
          language={language}
          warning={
            <InlineNotice kind="warning" title={t('restore.replaceTitle')} data-testid="restore-replace-warning">
              {t('restore.replaceBody')}
            </InlineNotice>
          }
        />
        {restoring ? (
          <div className="flex flex-col gap-2">
            <Working label={t('restore.working')} value={t('restore.workingValue')} testId="restore-progress" />
            <p className="text-body text-text-muted">{t('restore.workingNote')}</p>
          </div>
        ) : null}
      </div>
    )
    actions = (
      <>
        {/* Cancel at the start, the destructive verb at the end: never side by side (craft rules C5). */}
        <Button variant="secondary" onClick={flow.cancel} disabled={restoring} className="mr-auto">
          {t('restore.cancel')}
        </Button>
        {canRestore ? (
          <Button variant="danger" leadingIcon={TriangleAlert} loading={restoring} onClick={() => void flow.confirm()} data-testid="restore-confirm">
            {t('restore.confirm')}
          </Button>
        ) : (
          <Button variant="tonal" leadingIcon={FileText} onClick={() => void flow.start()}>
            {t('restore.tryAnother')}
          </Button>
        )}
      </>
    )
  } else if (state.step === 'failed') {
    const replaced = state.errorKey === 'errors.restoreFailedAfterReplace'
    body = (
      <InlineNotice kind="error" title={t('restore.failedTitle')} data-testid="restore-failed">
        {t(state.errorKey)}
      </InlineNotice>
    )
    actions = replaced ? (
      <Button variant="primary" leadingIcon={RotateCcw} onClick={onReload}>
        {t('restore.reload')}
      </Button>
    ) : (
      <>
        <Button variant="secondary" onClick={flow.cancel}>
          {t('restore.close')}
        </Button>
        <Button variant="tonal" leadingIcon={FileText} onClick={() => void flow.start()}>
          {t('restore.tryAnother')}
        </Button>
      </>
    )
  }

  return (
    <Sheet
      open={open}
      onClose={() => {
        if (!busy) flow.cancel()
      }}
      dismissOnScrim={!busy}
      showClose={!busy}
      title={state.step === 'password' ? t('restore.passwordTitle') : t('restore.title')}
      actions={actions}
    >
      <div data-testid="restore-sheet" data-step={state.step}>
        {body}
      </div>
    </Sheet>
  )
}

/**
 * What is running, in words at once; the progress bar joins only once the work has taken a second
 * (Doherty threshold, craft rules F17), so a quick check never flashes a bar.
 */
function Working({ label, value, testId }: { label: string; value: string; testId: string }) {
  const showProgress = useDelayedFlag(true, PROGRESS_DELAY_MS)
  return (
    <div role="status" className="flex flex-col gap-2" data-testid={testId}>
      <p className="text-label font-strong text-text">{label}</p>
      {showProgress ? <ProgressBar label={label} valueText={value} /> : null}
    </div>
  )
}

function PasswordStep({ errorKey, onUnlock, onCancel }: { errorKey: string | null; onUnlock: (password: string) => void; onCancel: () => void }) {
  const { t } = useTranslation('backup')
  const [password, setPassword] = useState('')
  const [empty, setEmpty] = useState(false)
  const submit = (event?: FormEvent): void => {
    event?.preventDefault()
    if (password.length === 0) {
      setEmpty(true)
      return
    }
    onUnlock(password)
  }
  const error = empty && password.length === 0 ? t('errors.passwordRequired') : errorKey ? t(errorKey) : undefined
  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate data-testid="restore-password">
      <p className="text-body text-text-muted">{t('restore.passwordBody')}</p>
      <PasswordField
        label={t('restore.passwordLabel')}
        value={password}
        autoComplete="current-password"
        onChange={(e) => setPassword(e.target.value)}
        error={error}
        data-testid="restore-password-input"
      />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {t('restore.cancel')}
        </Button>
        <Button variant="primary" leadingIcon={KeyRound} type="submit" data-testid="restore-unlock">
          {t('restore.unlock')}
        </Button>
      </div>
    </form>
  )
}
