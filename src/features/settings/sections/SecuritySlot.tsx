import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'

import { Skeleton } from '@/design/components'

// The lock module owns this section (docs/integration-notes/lock.md): loaded on demand, rendered bare.
const SecuritySettingsSection = lazy(() => import('@/features/settings/security/SecuritySettingsSection'))

/** Settings → Security: the lock module's section, with a sized skeleton while its chunk loads. */
export function SecuritySlot() {
  const { t } = useTranslation('settings')
  return (
    <Suspense
      fallback={
        <div aria-label={t('security.loading')} role="status" className="flex flex-col gap-3" data-testid="security-loading">
          <Skeleton width="40%" height={32} />
          <Skeleton height={72} />
          <Skeleton height={72} />
          <Skeleton height={72} />
        </div>
      }
    >
      <SecuritySettingsSection headingLevel="h2" hideTitle />
    </Suspense>
  )
}
