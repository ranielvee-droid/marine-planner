import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Skeleton, SkeletonText } from '@/design/components'

/** Skeleton shown while a lazy screen loads; only after 150 ms (DESIGN.md loading state). */
export function RouteFallback({ delayMs = 150 }: { delayMs?: number }) {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(delayMs <= 0)
  useEffect(() => {
    if (delayMs <= 0) return
    const timer = setTimeout(() => setVisible(true), delayMs)
    return () => clearTimeout(timer)
  }, [delayMs])
  return (
    <div aria-busy="true" className="flex flex-col gap-3 px-4 py-4 medium:px-6">
      <span className="sr-only">{t('shell:loadingScreen')}</span>
      {visible ? (
        <>
          <SkeletonText lines={2} className="max-w-md" />
          <Skeleton height={64} className="mt-3" />
          <Skeleton height={64} />
          <Skeleton height={64} />
        </>
      ) : null}
    </div>
  )
}
