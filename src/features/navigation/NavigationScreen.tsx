import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useDb } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { listNavLog } from '@/data/repositories/navLog'
import { Button, DisclaimerBanner, ListGroup, ListItem, PageContainer, SectionHeader, type TileTone } from '@/design/components'
import { ArrowDownToLine, BookOpen, Crosshair, Orbit, Radar, Route, ScrollText, SlidersHorizontal, Sparkles, Star, Sun, SunMedium, SunMoon, Sunrise, Telescope, Waves, type LucideIcon } from '@/design/icons'
import type { NavLogEntry } from '@/domain/types'

import { useAstro } from './astro'
import { useBodyName } from './bodies'
import { FigureText } from './components/figures'
import { entryResult, entryTitle } from './logSummary'
import { NAV_SETTINGS_PATH, TOOL_PATHS, logEntryPath, type ToolId } from './model'

type HubItem = { id: ToolId | 'settings'; path: string; icon: LucideIcon; tone: TileTone }

const GROUPS: readonly { id: 'sky' | 'lines' | 'compass' | 'passage' | 'reference'; items: readonly HubItem[] }[] = [
  {
    id: 'lines',
    items: [
      { id: 'sight', path: TOOL_PATHS.sight, icon: Telescope, tone: 'azure' },
      { id: 'fix', path: TOOL_PATHS.fix, icon: Crosshair, tone: 'indigo' },
      { id: 'noon', path: TOOL_PATHS.noon, icon: SunMedium, tone: 'teal' },
      { id: 'polaris', path: TOOL_PATHS.polaris, icon: Orbit, tone: 'navy' },
    ],
  },
  {
    id: 'compass',
    items: [
      { id: 'sunAzimuth', path: TOOL_PATHS.sunAzimuth, icon: Sun, tone: 'azure' },
      { id: 'amplitude', path: TOOL_PATHS.amplitude, icon: Sunrise, tone: 'indigo' },
      { id: 'bodyAzimuth', path: TOOL_PATHS.bodyAzimuth, icon: Star, tone: 'teal' },
    ],
  },
  {
    id: 'sky',
    items: [
      { id: 'sunMoon', path: TOOL_PATHS.sunMoon, icon: SunMoon, tone: 'azure' },
      { id: 'stars', path: TOOL_PATHS.stars, icon: Sparkles, tone: 'indigo' },
    ],
  },
  {
    id: 'passage',
    items: [
      { id: 'cpa', path: TOOL_PATHS.cpa, icon: Radar, tone: 'azure' },
      { id: 'squat', path: TOOL_PATHS.squat, icon: ArrowDownToLine, tone: 'indigo' },
      { id: 'tide', path: TOOL_PATHS.tide, icon: Waves, tone: 'teal' },
      { id: 'passage', path: TOOL_PATHS.passage, icon: Route, tone: 'navy' },
    ],
  },
  {
    id: 'reference',
    items: [
      { id: 'almanac', path: TOOL_PATHS.almanac, icon: BookOpen, tone: 'azure' },
      { id: 'log', path: TOOL_PATHS.log, icon: ScrollText, tone: 'indigo' },
      { id: 'settings', path: NAV_SETTINGS_PATH, icon: SlidersHorizontal, tone: 'navy' },
    ],
  },
]

/**
 * The Navigation tab: the fixed cross-check notice, then the tools in five groups (position lines, compass
 * checks, sky, passage and traffic, almanac and log), each a menu of white rows with a blue icon tile. Phone: the groups stack; from
 * 840 dp they sit in the page grid. Recent results take one cell of the same grid, each result under its
 * title (as in the log).
 */
export default function NavigationScreen() {
  const { t } = useTranslation('navigation')
  const navigate = useNavigate()
  return (
    <PageContainer variant="wide" columns={3} data-testid="nav-landing">
      {/* The width of its sentence, on one line wherever that fits. */}
      <div className="col-span-full flex">
        <DisclaimerBanner data-testid="nav-disclaimer" />
      </div>
      {GROUPS.map((group) => (
        <section key={group.id} aria-labelledby={`nav-group-${group.id}`} className="min-w-0" data-testid={`nav-group-${group.id}`}>
          <SectionHeader title={<span id={`nav-group-${group.id}`}>{t(`hub.groups.${group.id}.title`)}</span>} description={t(`hub.groups.${group.id}.description`)} />
          <ListGroup variant="rows" label={t(`hub.groups.${group.id}.title`)} className="mt-3">
            {group.items.map((item) => (
              <ListItem
                key={item.id}
                leadingIcon={item.icon}
                iconTone={item.tone}
                title={t(`hub.tools.${item.id}.title`)}
                supporting={t(`hub.tools.${item.id}.description`)}
                chevron
                onSelect={() => void navigate(item.path)}
                data-testid={`nav-tool-${item.id}`}
              />
            ))}
          </ListGroup>
        </section>
      ))}
      <RecentResults />
    </PageContainer>
  )
}

/** The three newest saved results, one tap from the hub (shown once something is saved). */
function RecentResults() {
  const { t } = useTranslation('navigation')
  const db = useDb()
  const navigate = useNavigate()
  const [entries, setEntries] = useState<NavLogEntry[]>([])
  const astro = useAstro(entries.length > 0)
  const bodyName = useBodyName(astro)
  useEffect(() => {
    let alive = true
    listNavLog(db, { limit: 3 })
      .then((rows) => alive && setEntries(rows))
      .catch((err: unknown) => reportError(err, { source: 'navigation.hub.recent' }))
    return () => {
      alive = false
    }
  }, [db])
  if (!astro || entries.length === 0) return null
  return (
    <section aria-labelledby="nav-recent" className="min-w-0" data-testid="nav-recent">
      <SectionHeader
        title={<span id="nav-recent">{t('hub.recent.title')}</span>}
        action={
          <Button variant="ghost" onClick={() => void navigate(TOOL_PATHS.log)}>
            {t('hub.recent.all')}
          </Button>
        }
      />
      <ListGroup label={t('hub.recent.title')} inset={false} className="mt-3">
        {entries.map((e) => (
          <ListItem
            key={e.id}
            title={entryTitle(e, t, bodyName)}
            supporting={
              // The result under its title (as in the log), then the time: the value never drifts across the row.
              <span className="flex flex-col gap-0.5">
                <FigureText text={entryResult(e, astro, t)} className="text-body text-text" data-testid="nav-recent-result" />
                <span className="numerals whitespace-nowrap">{astro.formatUtc(new Date(e.observedAt))}</span>
              </span>
            }
            chevron
            onSelect={() => void navigate(logEntryPath(e.id))}
          />
        ))}
      </ListGroup>
    </section>
  )
}
