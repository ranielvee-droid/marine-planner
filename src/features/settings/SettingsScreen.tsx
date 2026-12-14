import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'

import { useSettings } from '@/app/providers'
import { PanelLayout } from '@/app/shell/PanelLayout'
import { usePanelCapacity } from '@/app/shell/panels'
import { ListGroup, ListItem, PageContainer } from '@/design/components'
import { useThemeStore } from '@/design/theme'

import { DEFAULT_SECTION, SETTINGS_GROUPS, sectionFromPath, type InlineSectionId, type SettingsSection } from './sections'
import { AboutSection } from './sections/AboutSection'
import { AlertsSection } from './sections/AlertsSection'
import { AppearanceSection } from './sections/AppearanceSection'
import { ErrorLogSection } from './sections/ErrorLogSection'
import { LanguageSection } from './sections/LanguageSection'
import { SecuritySlot } from './sections/SecuritySlot'
import { TimeSection } from './sections/TimeSection'
import { UnitsSection } from './sections/UnitsSection'
import { zoneName } from './zoneOffset'

export interface SettingsScreenProps {
  /** Section to show; default from the URL (`/settings/:section`). */
  section?: InlineSectionId
  /** Autosave debounce for every field (tests pass 0; default 0 = immediate). */
  delay?: number
}

/**
 * `/settings` hub and `/settings/<section>`. One panel: the hub list, or one section full screen.
 * Two panels: the hub on the left, the chosen section on the right (Appearance when none is chosen).
 */
export default function SettingsScreen({ section: sectionProp, delay = 0 }: SettingsScreenProps) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  // One panel (phones, and tablets under 800 dp): the hub, or one section full screen. From two panels
  // the hub stays beside the section, the same rule PanelLayout uses.
  const compact = usePanelCapacity() === 1
  const fromUrl = sectionProp ?? sectionFromPath(pathname)
  const selected = fromUrl ?? (compact ? undefined : DEFAULT_SECTION)

  const open = (target: SettingsSection): void => {
    if (target.external) {
      void navigate(target.path)
      return
    }
    // On tablets the list stays put: swap the detail without stacking history entries.
    void navigate(target.path, { replace: !compact && fromUrl !== undefined })
  }

  const list = <SettingsHub selected={compact ? undefined : selected} onOpen={open} />
  const detail = selected ? (
    // The form width (left-aligned on the title gutter); bottom room so a toast never covers the last row.
    <PageContainer key={selected} padY={false} className="flex flex-col pt-4 pb-24 medium:pt-6" data-testid="settings-detail">
      {renderSection(selected, delay)}
    </PageContainer>
  ) : undefined

  return <PanelLayout list={list} detail={detail} compactPanel={fromUrl ? 'detail' : 'list'} />
}

function renderSection(section: InlineSectionId, delay: number): ReactNode {
  switch (section) {
    case 'appearance':
      return <AppearanceSection delay={delay} />
    case 'language':
      return <LanguageSection delay={delay} />
    case 'units':
      return <UnitsSection delay={delay} />
    case 'time':
      return <TimeSection delay={delay} />
    case 'alerts':
      return <AlertsSection delay={delay} />
    case 'security':
      return <SecuritySlot />
    case 'errors':
      return <ErrorLogSection />
    case 'about':
      return <AboutSection />
  }
}

/** The hub: grouped rows, each with its current value as supporting text. */
export function SettingsHub({ selected, onOpen }: { selected?: InlineSectionId; onOpen: (section: SettingsSection) => void }) {
  const { t } = useTranslation('settings')
  const summary = useSummaries()
  return (
    <nav aria-label={t('hubLabel')} data-testid="settings-hub">
      <PageContainer variant="dashboard" padY={false} className="flex flex-col gap-6 pt-4 pb-24 medium:pt-6">
        {SETTINGS_GROUPS.map((group) => (
          <section key={group.id} aria-labelledby={`settings-group-${group.id}`} className="flex flex-col gap-2">
            <h2 id={`settings-group-${group.id}`} className="px-1 text-label font-strong text-text-muted">
              {t(`groups.${group.id}`)}
            </h2>
            <ListGroup label={t(`groups.${group.id}`)}>
              {group.sections.map((section) => (
                <ListItem
                  key={section.id}
                  leadingIcon={section.icon}
                  title={t(`sections.${section.id}.title`)}
                  supporting={summary[section.id]}
                  chevron={selected !== section.id}
                  selected={selected === section.id}
                  onSelect={() => onOpen(section)}
                  data-testid={`settings-row-${section.id}`}
                />
              ))}
            </ListGroup>
          </section>
        ))}
      </PageContainer>
    </nav>
  )
}

function useSummaries(): Record<SettingsSection['id'], ReactNode> {
  const { t } = useTranslation('settings')
  const { settings } = useSettings()
  const theme = useThemeStore((s) => s.theme)
  const units = settings.units
  const time = settings.time
  const months = [...settings.alerts.monthsBefore].sort((a, b) => b - a)
  const unitText = [units.distance, units.depth, units.speed, units.temperature, units.pressure].map((u) => t(`units.values.${u}`)).join(', ')
  return {
    appearance: t('sections.appearance.summary', { theme: t(`appearance.themes.${theme}`) }),
    language: t(`language.${settings.language}`),
    units: unitText,
    time: time.display === 'utc' ? t('time.summaryUtc') : t('time.summaryZone', { offset: zoneName(time.zoneOffsetMinutes) }),
    alerts: months.length > 0 ? months.map((m) => t('alerts.months', { count: m })).join(', ') : t('alerts.noneNote'),
    security: t('sections.security.summary'),
    backup: t('sections.backup.summary'),
    ship: t('sections.ship.summary'),
    errors: t('sections.errors.summary'),
    about: t('sections.about.summary'),
  }
}
