import { useTranslation } from 'react-i18next'

import { InlineNotice, PageContainer, SectionHeader } from '@/design/components'
import { Compass, Gauge, Radio, Ruler, Telescope, Waves, type LucideIcon } from '@/design/icons'
import { ToolPreviewList } from '@/features/planner/ToolPreviewList'

interface ToolEntry {
  id: 'compassError' | 'celestial' | 'cpa' | 'ukc' | 'tides' | 'passage'
  icon: LucideIcon
}

const TOOLS: readonly ToolEntry[] = [
  { id: 'compassError', icon: Compass },
  { id: 'celestial', icon: Telescope },
  { id: 'cpa', icon: Radio },
  { id: 'ukc', icon: Ruler },
  { id: 'tides', icon: Waves },
  { id: 'passage', icon: Gauge },
]

/**
 * Navigation tab landing, until the calculators ship: one notice (polish review #7) that says the tools
 * arrive in app updates and carries the fixed cross-check sentence word for word, then the tools as
 * static entries (ToolPreviewList: no targets, no chevrons, no per-row chips). A hub, so it uses the
 * width: the `wide` page, and from 840 dp the six tools as a grid of plain items (3 columns from 1200).
 */
export default function NavigationScreen() {
  const { t } = useTranslation('navigation')
  return (
    <PageContainer variant="wide" columns={3} data-testid="nav-landing">
      <InlineNotice kind="info" compact role="note" title={t('notice.title')} data-testid="nav-notice" className="col-span-full max-w-3xl">
        <p>{t('notice.body')}</p>
        {/* The fixed cross-check sentence (common: disclaimer.crossCheck), never reworded here. */}
        <p data-testid="nav-disclaimer" data-disclaimer="" className="mt-1">
          {t('common:disclaimer.crossCheck')}
        </p>
      </InlineNotice>
      <section aria-labelledby="nav-tools-title" className="col-span-full">
        <SectionHeader title={<span id="nav-tools-title">{t('toolsHeading')}</span>} />
        <ToolPreviewList
          label={t('toolsHeading')}
          columns={3}
          className="mt-3"
          tools={TOOLS.map((tool) => ({
            id: tool.id,
            icon: tool.icon,
            title: t(`tools.${tool.id}.title`),
            description: t(`tools.${tool.id}.supporting`),
          }))}
        />
      </section>
    </PageContainer>
  )
}
