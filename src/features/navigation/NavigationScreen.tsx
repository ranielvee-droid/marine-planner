import { Telescope } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PanelLayout } from '@/app/shell/PanelLayout'
import { DisclaimerBanner, EmptyState, ListGroup, ListItem, SectionHeader, StatusChip } from '@/design/components'
import { Compass, Gauge, Radio, Ruler, Waves, type LucideIcon } from '@/design/icons'

interface ToolEntry {
  id: 'compassError' | 'celestial' | 'cpa' | 'ukc' | 'tides' | 'passage'
  icon: LucideIcon
}

// Telescope is not in src/design/icons.ts yet (request in docs/integration-notes/shell.md).
const TOOLS: readonly ToolEntry[] = [
  { id: 'compassError', icon: Compass },
  { id: 'celestial', icon: Telescope },
  { id: 'cpa', icon: Radio },
  { id: 'ukc', icon: Ruler },
  { id: 'tides', icon: Waves },
  { id: 'passage', icon: Gauge },
]

/** Navigation tab landing (Phase 1): the cross-check note and the tools that arrive later. */
export default function NavigationScreen() {
  const { t } = useTranslation('navigation')

  const list = (
    <div className="flex flex-col gap-4 px-4 py-4 medium:px-6 medium:py-6">
      <p className="text-body text-text-muted">{t('intro')}</p>
      <DisclaimerBanner data-testid="nav-disclaimer" />
      <div>
        <SectionHeader title={t('toolsHeading')} />
        <ListGroup label={t('toolsHeading')} className="mt-3">
          {TOOLS.map((tool) => (
            <ListItem
              key={tool.id}
              leadingIcon={tool.icon}
              title={t(`tools.${tool.id}.title`)}
              supporting={
                <>
                  <span className="block">{t(`tools.${tool.id}.supporting`)}</span>
                  <StatusChip kind="neutral" size="sm" label={t('laterPhase')} className="mt-2" />
                </>
              }
            />
          ))}
        </ListGroup>
      </div>
    </div>
  )

  const detail = (
    <div className="flex min-h-full items-center justify-center px-4 medium:px-6">
      <EmptyState icon={Compass} title={t('empty.title')} body={t('empty.body')} />
    </div>
  )

  return <PanelLayout list={list} detail={detail} stackOnCompact={['list']} />
}
