import { memo, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'

import { Card, CardHeader, CardTitle, IconButton } from '@/design/components'
import { cn } from '@/design/cn'
import { HardDrive, type LucideIcon, Settings, Ship } from '@/design/icons'

export interface QuickActionsProps {
  backingUp: boolean
  onBackup: () => void
  onShip: () => void
  onSettings: () => void
  className?: string
  style?: CSSProperties
}

interface Action {
  id: string
  icon: LucideIcon
  label: string
  onClick: () => void
  busy?: boolean
}

/** Three large labelled actions; the FAB stays hidden in Phase 1. */
export const QuickActions = memo(function QuickActions({ backingUp, onBackup, onShip, onSettings, className, style }: QuickActionsProps) {
  const { t } = useTranslation('home')
  const actions: Action[] = [
    { id: 'backup', icon: HardDrive, label: t('quick.backup'), onClick: onBackup, busy: backingUp },
    { id: 'ship', icon: Ship, label: t('quick.ship'), onClick: onShip },
    { id: 'settings', icon: Settings, label: t('quick.settings'), onClick: onSettings },
  ]
  return (
    <Card as="section" aria-labelledby="home-quick-title" data-testid="home-quick" style={style} className={cn('flex flex-col gap-3', className)}>
      <CardHeader>
        <CardTitle id="home-quick-title" as="h2">
          {t('quick.title')}
        </CardTitle>
      </CardHeader>
      <ul className="grid grid-cols-3 gap-2">
        {actions.map((action) => (
          <li key={action.id} className="flex min-w-0 flex-col items-center gap-1 text-center">
            <IconButton
              icon={action.icon}
              label={action.label}
              variant="tonal"
              size="lg"
              disabled={action.busy}
              aria-busy={action.busy || undefined}
              onClick={action.onClick}
              data-testid={`home-quick-${action.id}`}
            />
            <span aria-hidden className="text-label font-strong text-text">
              {action.label}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
})
