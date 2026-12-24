import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Button, EmptyState, InlineNotice, PageContainer, Skeleton } from '@/design/components'
import { GraduationCap, RotateCcw } from '@/design/icons'


export interface StudyFallbackProps {
  api: { load: { state: 'loading' | 'error' | 'ready' }; reload: () => void }
}

/** What every study screen shows until its data is there: loading, a read error, or no profile yet. */
export function StudyFallback({ api }: StudyFallbackProps) {
  const { t } = useTranslation('study')
  const navigate = useNavigate()
  if (api.load.state === 'loading') {
    return (
      <PageContainer variant="dashboard" className="flex flex-col gap-4" aria-hidden data-testid="study-loading">
        <Skeleton height={150} className="rounded-card" />
        <Skeleton height={320} className="rounded-card" />
      </PageContainer>
    )
  }
  if (api.load.state === 'error') {
    return (
      <PageContainer>
        <InlineNotice
          kind="error"
          action={
            <Button variant="ghost" leadingIcon={RotateCcw} onClick={api.reload}>
              {t('retry')}
            </Button>
          }
        >
          {t('loadError')}
        </InlineNotice>
      </PageContainer>
    )
  }
  return (
    <PageContainer data-testid="study-no-person">
      <EmptyState
        icon={GraduationCap}
        title={t('noPersonTitle')}
        body={t('noPersonBody')}
        action={
          <Button variant="primary" onClick={() => void navigate('/onboarding')}>
            {t('noPersonAction')}
          </Button>
        }
      />
    </PageContainer>
  )
}
