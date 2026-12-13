import { useTranslation } from 'react-i18next'

import { DisclaimerBanner, InlineNotice, ListGroup, ListItem, SectionHeader } from '@/design/components'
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
 * Navigation tab landing (Phase 1): the cross-check note, one notice that the tools arrive in app
 * updates, and the tools as static rows (not focusable, no pressed state: nothing opens yet). A
 * single centred column on every size; the list / detail panels come with the first real tool.
 */
export default function NavigationScreen() {
  const { t } = useTranslation('navigation')
  return (
    <div className="mx-auto flex w-full max-w-160 flex-col gap-6 px-4 py-4 medium:px-6 medium:py-8">
      <p className="text-body text-text-muted">{t('intro')}</p>
      <DisclaimerBanner data-testid="nav-disclaimer" />
      <InlineNotice kind="info" title={t('notice.title')}>
        {t('notice.body')}
      </InlineNotice>
      <div>
        <SectionHeader title={t('toolsHeading')} />
        <ListGroup label={t('toolsHeading')} className="mt-3">
          {TOOLS.map((tool) => (
            <ListItem key={tool.id} leadingIcon={tool.icon} title={t(`tools.${tool.id}.title`)} supporting={t(`tools.${tool.id}.supporting`)} />
          ))}
        </ListGroup>
      </div>
    </div>
  )
}
