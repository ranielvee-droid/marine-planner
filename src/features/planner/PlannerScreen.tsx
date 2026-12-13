import { useTranslation } from 'react-i18next'

import { PanelLayout } from '@/app/shell/PanelLayout'
import { EmptyState, ListGroup, ListItem, SectionHeader, StatusChip } from '@/design/components'
import { Anchor, CalendarDays, LifeBuoy, ShieldCheck, type LucideIcon } from '@/design/icons'

interface UpcomingArea {
  id: 'watch' | 'duties' | 'maintenance' | 'inspections'
  icon: LucideIcon
}

const AREAS: readonly UpcomingArea[] = [
  { id: 'watch', icon: CalendarDays },
  { id: 'duties', icon: Anchor },
  { id: 'maintenance', icon: LifeBuoy },
  { id: 'inspections', icon: ShieldCheck },
]

/** Planner tab landing (Phase 1): what the planner will hold, and that it arrives later. */
export default function PlannerScreen() {
  const { t } = useTranslation('planner')

  const list = (
    <div className="px-4 py-4 medium:px-6 medium:py-6">
      <SectionHeader title={t('upcoming.heading')} description={t('upcoming.description')} />
      <ListGroup label={t('upcoming.heading')} className="mt-3">
        {AREAS.map((area) => (
          <ListItem
            key={area.id}
            leadingIcon={area.icon}
            title={t(`upcoming.${area.id}.title`)}
            supporting={
              <>
                <span className="block">{t(`upcoming.${area.id}.supporting`)}</span>
                <StatusChip kind="neutral" size="sm" label={t('upcoming.laterPhase')} className="mt-2" />
              </>
            }
          />
        ))}
      </ListGroup>
    </div>
  )

  const detail = (
    <div className="flex min-h-full items-center justify-center px-4 medium:px-6">
      <EmptyState data-testid="planner-empty" icon={CalendarDays} title={t('empty.title')} body={t('empty.body')} />
    </div>
  )

  return <PanelLayout list={list} detail={detail} stackOnCompact={['detail', 'list']} />
}
