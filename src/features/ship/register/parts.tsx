import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Button, EmptyState, InlineNotice, PageContainer, Skeleton, StatusChip, Tag } from '@/design/components'
import { CircleAlert, Package, RotateCcw, Ship as ShipIcon, type LucideIcon } from '@/design/icons'
import type { DueStatusWord } from '@/domain/shipDue'
import { dueStatusKind } from '@/domain/shipDue'
import type { LsaStatusOverride } from '@/domain/types'

/** The placard of a tracked date or an item: icon + word (Expired, Overdue, Due soon, OK, No date). */
export function DueStatusChip({ status, size = 'sm', 'data-testid': testId }: { status: DueStatusWord; size?: 'sm' | 'md' | 'lg'; 'data-testid'?: string }) {
  const { t } = useTranslation()
  return <StatusChip kind={dueStatusKind(status)} label={t(`shipregister:dueStatus.${status}`)} size={size} data-testid={testId ?? 'equipment-status'} data-word={status} />
}

const FLAG_ICONS: Record<Exclude<LsaStatusOverride, 'none'>, LucideIcon> = {
  out_of_service: CircleAlert,
  landed_for_service: Package,
}

/** "Out of service" / "Landed for service": a neutral fact beside the status, never the status itself. */
export function FlagTag({ flag, size = 'sm' }: { flag: Exclude<LsaStatusOverride, 'none'> | null; size?: 'sm' | 'md' }) {
  const { t } = useTranslation()
  if (!flag) return null
  return <Tag icon={FLAG_ICONS[flag]} label={t(`shipregister:overrides.${flag}`)} size={size} data-testid="equipment-flag" />
}

/** "Verify against your ship's PMS, flag and manufacturer" next to default intervals (brief: binding). */
export function VerifyNote({ className, testId = 'ship-verify-note' }: { className?: string; testId?: string }) {
  const { t } = useTranslation('ship-equipment')
  return (
    <InlineNotice kind="caution" compact className={className} data-testid={testId}>
      {t('verify')}
    </InlineNotice>
  )
}

/** No current contract, so no ship register to show: one sentence and the way to fix it (C19). */
export function NoCurrentShip({ testId }: { testId: string }) {
  const { t } = useTranslation('ship-equipment')
  const navigate = useNavigate()
  return (
    <PageContainer className="flex min-h-full items-center">
      <EmptyState
        data-testid={testId}
        icon={ShipIcon}
        title={t('noShip.title')}
        body={t('noShip.body')}
        action={
          <Button variant="tonal" leadingIcon={ShipIcon} onClick={() => void navigate('/ship')}>
            {t('noShip.action')}
          </Button>
        }
      />
    </PageContainer>
  )
}

/** The register could not be read: what happened and Retry (B8). */
export function RegisterLoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation('ship-equipment')
  return (
    <PageContainer>
      <InlineNotice
        kind="error"
        data-testid="ship-register-error"
        action={
          <Button variant="ghost" leadingIcon={RotateCcw} onClick={onRetry}>
            {t('retry')}
          </Button>
        }
      >
        {t('loadError')}
      </InlineNotice>
    </PageContainer>
  )
}

/** Rows at the size of the final content (loading state). */
export function ListSkeleton({ testId, rows = 5 }: { testId: string; rows?: number }) {
  return (
    <PageContainer variant="dashboard" className="flex flex-col gap-3" aria-hidden data-testid={testId}>
      <Skeleton height={56} />
      <Skeleton height={40} width="70%" />
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height={72} />
      ))}
    </PageContainer>
  )
}
