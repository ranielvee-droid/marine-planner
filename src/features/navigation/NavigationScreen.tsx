import { useTranslation } from 'react-i18next'

import { DisclaimerBanner, InlineNotice, ListGroup, ListItem, SectionHeader, StatusChip } from '@/design/components'
import { Compass, Gauge, Radio, Ruler, Telescope, Waves, type LucideIcon } from '@/design/icons'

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
 * Navigation tab landing (Phase 1): one notice that says what the tools are and that they arrive in
 * app updates, the fixed cross-check note, and the tools as static rows (not focusable, no pressed
 * state, no chevron), each tagged with a neutral "Coming" placard so none reads as a row that does
 * nothing. A single centred column on every size; the list / detail panels come with the first tool.
 */
export default function NavigationScreen() {
  const { t } = useTranslation('navigation')
  return (
    <div className="mx-auto flex w-full max-w-160 flex-col gap-6 px-4 py-4 medium:px-6 medium:py-8">
      <InlineNotice kind="info" title={t('notice.title')} data-testid="nav-notice">
        {t('notice.body')}
      </InlineNotice>
      <DisclaimerBanner data-testid="nav-disclaimer" />
      <div>
        <SectionHeader title={t('toolsHeading')} />
        <ListGroup label={t('toolsHeading')} className="mt-3">
          {TOOLS.map((tool) => (
            <ListItem
              key={tool.id}
              leadingIcon={tool.icon}
              title={t(`tools.${tool.id}.title`)}
              supporting={t(`tools.${tool.id}.supporting`)}
              trailing={<StatusChip kind="neutral" size="sm" label={t('coming')} />}
            />
          ))}
        </ListGroup>
      </div>
    </div>
  )
}
