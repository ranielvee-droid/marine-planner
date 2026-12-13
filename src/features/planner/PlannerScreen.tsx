import { useTranslation } from 'react-i18next'

import { InlineNotice, ListGroup, ListItem, SectionHeader } from '@/design/components'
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

/**
 * Planner tab landing (Phase 1): one notice that the tools arrive in app updates, then what the tab
 * will hold as static rows (not focusable, no pressed state: nothing opens yet). A single centred
 * column on every size; the list / detail panels come with the first real tool.
 */
export default function PlannerScreen() {
  const { t } = useTranslation('planner')
  return (
    <div data-testid="planner-empty" className="mx-auto flex w-full max-w-160 flex-col gap-6 px-4 py-4 medium:px-6 medium:py-8">
      <InlineNotice kind="info" title={t('notice.title')}>
        {t('notice.body')}
      </InlineNotice>
      <div>
        <SectionHeader title={t('upcoming.heading')} />
        <ListGroup label={t('upcoming.heading')} className="mt-3">
          {AREAS.map((area) => (
            <ListItem key={area.id} leadingIcon={area.icon} title={t(`upcoming.${area.id}.title`)} supporting={t(`upcoming.${area.id}.supporting`)} />
          ))}
        </ListGroup>
      </div>
    </div>
  )
}
