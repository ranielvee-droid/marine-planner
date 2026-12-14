import { useTranslation } from 'react-i18next'

import { InlineNotice, PageContainer, SectionHeader } from '@/design/components'
import { CalendarDays, ClipboardList, LifeBuoy, ShieldCheck, type LucideIcon } from '@/design/icons'
import { ClockStrip } from '@/features/home/ClockStrip'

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
 * Planner tab landing, until its tools ship. Tablets (600 dp wide and at least 560 dp tall) open on
 * the live readout strip (UTC, ship time, next watch) from Home's clock. Then one compact notice
 * that the tools arrive in app updates, and what the tab holds as static entries (ToolPreviewList:
 * no targets, no chips). A hub, so it uses the width: the `wide` page, and from 840 dp the tools as
 * a grid of plain items (two columns: four tools make two even rows, never three and an orphan).
 */
export default function PlannerScreen() {
  const { t } = useTranslation('planner')
  return (
    <PageContainer variant="wide" columns={2} data-testid="planner-empty">
      <ClockStrip className="col-span-full hidden medium:[@media(min-height:560px)]:grid" />
      <InlineNotice kind="info" compact title={t('notice.title')} data-testid="planner-notice" className="col-span-full max-w-3xl">
        {t('notice.body')}
      </InlineNotice>
      <section aria-labelledby="planner-tools-title" className="col-span-full">
        <SectionHeader title={<span id="planner-tools-title">{t('upcoming.heading')}</span>} />
        <ToolPreviewList
          label={t('upcoming.heading')}
          columns={2}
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
