import { memo } from 'react'
import { useTranslation } from 'react-i18next'

import { StatTile } from '@/design/components'
import { cn } from '@/design/cn'
import { CircleAlert, ClipboardList, Clock } from '@/design/icons'

import type { ItemsState } from '../statusProvider'

export interface StatTilesProps {
  items: ItemsState
  /** Job orders due today and not done; null while they load or when they could not be read. */
  jobsToday: number | null
  onOpenAttention: () => void
  onOpenPlanner: () => void
  className?: string
}

/**
 * Three figures side by side: overdue, due soon, jobs today. A tile takes its red or amber only when it
 * counts something; a zero is a white tile. While a figure is unknown the tile shows a dash, never a zero.
 */
export const StatTiles = memo(function StatTiles({ items, jobsToday, onOpenAttention, onOpenPlanner, className }: StatTilesProps) {
  const { t } = useTranslation('home')
  const ready = items.state === 'ready'
  const overdue = ready ? items.overdue.length : null
  const soon = ready ? items.expiringSoon.length : null
  const figure = (n: number | null) => (n === null ? '–' : n)
  return (
    <div role="group" aria-label={t('tiles.label')} className={cn('grid grid-cols-3 gap-2.5 medium:gap-4', className)} data-testid="home-tiles">
      <StatTile
        icon={CircleAlert}
        label={t('tiles.overdue')}
        value={figure(overdue)}
        tone={overdue ? 'overdue' : 'plain'}
        onSelect={overdue ? onOpenAttention : undefined}
        data-testid="home-overdue-count"
      />
      <StatTile icon={Clock} label={t('tiles.soon')} value={figure(soon)} tone={soon ? 'due' : 'plain'} onSelect={soon ? onOpenAttention : undefined} data-testid="home-expiring-count" />
      <StatTile icon={ClipboardList} label={t('tiles.jobs')} value={figure(jobsToday)} tone={jobsToday ? 'blue' : 'plain'} onSelect={onOpenPlanner} data-testid="home-jobs-count" />
    </div>
  )
})
