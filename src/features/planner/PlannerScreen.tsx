import { useTranslation } from 'react-i18next'

import { InlineNotice, PageContainer, SectionHeader } from '@/design/components'
import { CalendarDays, ClipboardList, LifeBuoy, ShieldCheck, type LucideIcon } from '@/design/icons'

import { ToolPreviewList } from './ToolPreviewList'

interface UpcomingArea {
  id: 'watch' | 'duties' | 'maintenance' | 'inspections'
  icon: LucideIcon
}

const AREAS: readonly UpcomingArea[] = [
  { id: 'watch', icon: CalendarDays },
  { id: 'duties', icon: ClipboardList },
  { id: 'maintenance', icon: LifeBuoy },
  { id: 'inspections', icon: ShieldCheck },
]

/**
 * Planner tab landing, until its tools ship: one compact notice that they arrive in app updates, then
 * what the tab holds as static entries (ToolPreviewList: no targets, no chips). Left-aligned on the
 * title gutter at form width; a two-column grid from 840 dp.
 */
export default function PlannerScreen() {
  const { t } = useTranslation('planner')
  return (
    <PageContainer data-testid="planner-empty" className="flex flex-col gap-6">
      <InlineNotice kind="info" compact title={t('notice.title')} data-testid="planner-notice">
        {t('notice.body')}
      </InlineNotice>
      <section aria-labelledby="planner-tools-title">
        <SectionHeader title={<span id="planner-tools-title">{t('upcoming.heading')}</span>} />
        <ToolPreviewList
          label={t('upcoming.heading')}
          className="mt-3"
          tools={AREAS.map((area) => ({
            id: area.id,
            icon: area.icon,
            title: t(`upcoming.${area.id}.title`),
            description: t(`upcoming.${area.id}.supporting`),
          }))}
        />
      </section>
    </PageContainer>
  )
}
