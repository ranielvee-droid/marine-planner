import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'

import { useSettings } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { hasPin } from '@/data/security'
import type { Settings } from '@/domain/settings'
import { InlineNotice, Skeleton, Button } from '@/design/components'

import { safeNext } from './paths'
import { SetPinFlow, type SetPinResult } from './SetPinFlow'

/**
 * `/onboarding/pin`: choose a PIN, then app lock is switched on (and fingerprint, if confirmed).
 * `?next=/path` says where to go afterwards (default Home); Cancel goes there too, without changes.
 * If a PIN already exists the flow asks for it first, so this page can never replace a PIN silently.
 */
export default function SetPinScreen() {
  const { t } = useTranslation('lock')
  const { patchSetting } = useSettings()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const [existing, setExisting] = useState<boolean | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    hasPin().then(
      (value) => {
        if (alive) setExisting(value)
      },
      (err: unknown) => {
        reportError(err, { source: 'lock.hasPin' })
        if (alive) setFailed(true)
      },
    )
    return () => {
      alive = false
    }
  }, [attempt])

  const write = async (patch: Partial<Settings['security']>): Promise<void> => {
    try {
      await patchSetting('security', patch)
    } catch (err) {
      reportError(err, { source: 'lock.setPinScreen' })
    }
  }

  // App lock goes on as soon as the PIN is stored, even if the person leaves at the fingerprint step.
  const onDone = async (result: SetPinResult): Promise<void> => {
    if (result.biometric) await write({ biometric: true })
    navigate(next, { replace: true })
  }

  return (
    <div data-testid="set-pin-screen" className="flex min-h-full flex-col items-center justify-center px-4 py-6 medium:px-6">
      {failed ? (
        <InlineNotice
          kind="error"
          title={t('settings.loadError')}
          className="w-full max-w-sm"
          action={
            <Button
              variant="ghost"
              onClick={() => {
                setFailed(false)
                setAttempt((n) => n + 1)
              }}
            >
              {t('common:actions.retry')}
            </Button>
          }
        />
      ) : existing === null ? (
        <div className="flex w-full max-w-sm flex-col items-center gap-4" aria-hidden>
          <Skeleton width={56} height={56} />
          <Skeleton width="70%" height={32} />
          <Skeleton width="100%" height={248} />
        </div>
      ) : (
        <SetPinFlow mode={existing ? 'change' : 'set'} layout="screen" headingLevel="h2" onSaved={() => void write({ appLock: true })} onDone={(r) => void onDone(r)} onCancel={() => navigate(next, { replace: true })} />
      )}
    </div>
  )
}
