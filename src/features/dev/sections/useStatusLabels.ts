import { useTranslation } from 'react-i18next'

import type { StatusKind } from '@/design/components'

/** Realistic status words for the gallery ("Due in 12 d", "Overdue 3 d"). */
export function useStatusLabels(): Record<StatusKind, string> {
  const { t } = useTranslation('dev')
  return {
    ok: t('kit.status.ok'),
    due: t('kit.status.dueIn', { count: 12 }),
    overdue: t('kit.status.overdueBy', { count: 3 }),
    info: t('kit.status.info'),
    neutral: t('kit.status.notTracked'),
  }
}
