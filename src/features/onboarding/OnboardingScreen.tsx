import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useDb } from '@/app/providers'
import { loadDraft } from '@/data/autosave/drafts'
import { reportError } from '@/data/platform/errorReporting'
import { getFirstPerson } from '@/data/repositories'
import { Button, EmptyState, InlineNotice, Skeleton, SkeletonText } from '@/design/components'
import { House } from '@/design/icons'
import { currentLanguage } from '@/i18n'

import { DRAFT_KEY, repairDraft, type OnboardingDraft } from './model'
import { OnboardingFlow } from './OnboardingFlow'
import { OnboardingFrame } from './OnboardingFrame'
import { onboardingPreviewActive } from './preview'

type LoadState = { status: 'loading' } | { status: 'error' } | { status: 'done' } | { status: 'ready'; draft: OnboardingDraft; hadDraft: boolean }

/** How long the skeleton waits before it shows (DESIGN.md loading state: only if not ready in 150 ms). */
const SKELETON_DELAY_MS = 150

/**
 * `/onboarding[/<step>]`: reads the saved draft (relaunch resumes at the saved step), then hands
 * over to the flow. A device that already has a profile gets a "setup is complete" state instead,
 * so finishing twice can never create a second person.
 */
export default function OnboardingScreen() {
  const db = useDb()
  const { t } = useTranslation('onboarding')
  const navigate = useNavigate()
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [showSkeleton, setShowSkeleton] = useState(false)

  useEffect(() => {
    let alive = true
    const timer = setTimeout(() => alive && setShowSkeleton(true), SKELETON_DELAY_MS)
    const preview = onboardingPreviewActive()
    Promise.all([loadDraft(db, DRAFT_KEY), getFirstPerson(db)]).then(
      ([raw, person]) => {
        if (!alive) return
        if (person && !preview) {
          setState({ status: 'done' })
          return
        }
        setState({ status: 'ready', draft: repairDraft(raw, currentLanguage()), hadDraft: raw !== null })
      },
      (err: unknown) => {
        reportError(err, { source: 'onboarding.load' })
        if (alive) setState({ status: 'error' })
      },
    )
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [db, attempt])

  if (state.status === 'ready') return <OnboardingFlow initialDraft={state.draft} resumed={state.hadDraft} preview={onboardingPreviewActive()} />

  return (
    <OnboardingFrame>
      <div className="mx-auto flex w-full max-w-160 flex-1 flex-col px-4 py-8 medium:px-8">
        {state.status === 'loading' ? (
          showSkeleton ? (
            <div data-testid="onboarding-loading" aria-busy="true" aria-label={t('load.busy')} className="flex flex-col gap-6">
              <Skeleton width={64} height={64} />
              <Skeleton width="70%" height={32} />
              <SkeletonText lines={3} />
              <Skeleton width="100%" height={72} />
              <Skeleton width="100%" height={72} />
            </div>
          ) : null
        ) : state.status === 'error' ? (
          <InlineNotice
            kind="error"
            title={t('load.errorTitle')}
            action={
              <Button variant="ghost" onClick={() => setAttempt((n) => n + 1)}>
                {t('actions.retry')}
              </Button>
            }
          >
            {t('load.errorBody')}
          </InlineNotice>
        ) : (
          <EmptyState
            data-testid="onboarding-done"
            icon={House}
            title={t('alreadyDone.title')}
            body={t('alreadyDone.body')}
            className="my-auto"
            action={
              <Button variant="tonal" onClick={() => navigate('/', { replace: true })}>
                {t('actions.goHome')}
              </Button>
            }
          />
        )}
      </div>
    </OnboardingFrame>
  )
}
