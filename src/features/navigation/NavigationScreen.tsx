import { useTranslation } from 'react-i18next'

import { DisclaimerBanner, InlineNotice, PageContainer, SectionHeader } from '@/design/components'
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
 * Navigation tab landing, until the calculators ship: one compact notice that they arrive in app
 * updates, the fixed cross-check note (word for word), and the tools as static entries
 * (ToolPreviewList: no targets, no chevrons, no per-row chips). Left-aligned on the title gutter at
 * form width; a two-column grid from 840 dp.
 */
export default function NavigationScreen() {
  const { t } = useTranslation('navigation')
  return (
    <PageContainer data-testid="nav-landing" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <InlineNotice kind="info" compact title={t('notice.title')} data-testid="nav-notice">
          {t('notice.body')}
        </InlineNotice>
        <DisclaimerBanner data-testid="nav-disclaimer" />
      </div>
      <section aria-labelledby="nav-tools-title">
        <SectionHeader title={<span id="nav-tools-title">{t('toolsHeading')}</span>} />
        <ToolPreviewList
          label={t('toolsHeading')}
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
