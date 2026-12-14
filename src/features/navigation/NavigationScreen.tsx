import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useDb } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { listNavLog } from '@/data/repositories/navLog'
import { Button, DisclaimerBanner, ListGroup, ListItem, PageContainer, SectionHeader } from '@/design/components'
import type { NavLogEntry } from '@/domain/types'

import { useAstro } from './astro'
import { useBodyName } from './bodies'
import { entryResult, entryTitle } from './logSummary'
import { NAV_SETTINGS_PATH, TOOL_PATHS, logEntryPath, type ToolId } from './model'

type HubItem = { id: ToolId | 'settings'; path: string }

const GROUPS: readonly { id: 'lines' | 'compass' | 'reference'; items: readonly HubItem[] }[] = [
  {
    id: 'lines',
    items: [
      { id: 'sight', path: TOOL_PATHS.sight },
      { id: 'fix', path: TOOL_PATHS.fix },
    ],
  },
  {
    id: 'compass',
    items: [
      { id: 'sunAzimuth', path: TOOL_PATHS.sunAzimuth },
      { id: 'amplitude', path: TOOL_PATHS.amplitude },
      { id: 'bodyAzimuth', path: TOOL_PATHS.bodyAzimuth },
    ],
  },
  {
    id: 'reference',
    items: [
      { id: 'almanac', path: TOOL_PATHS.almanac },
      { id: 'log', path: TOOL_PATHS.log },
      { id: 'settings', path: NAV_SETTINGS_PATH },
    ],
  },
]

/**
 * The Navigation tab: the fixed cross-check notice, then the tools in three groups (position lines, compass
 * checks, almanac and log). Each group is one list container (one raised surface, hairline rows, a chevron
 * because each row opens a tool), never a card per tool or a row of icon cards (craft rules D7, D14). Phone:
 * the groups stack; from 840 dp they sit in the page grid, three across from 1200 dp.
 */
export default function NavigationScreen() {
  const { t } = useTranslation('navigation')
  const navigate = useNavigate()
  return (
    <PageContainer variant="wide" columns={3} data-testid="nav-landing">
      <DisclaimerBanner data-testid="nav-disclaimer" className="col-span-full max-w-3xl" />
      {GROUPS.map((group) => (
        <section key={group.id} aria-labelledby={`nav-group-${group.id}`} className="min-w-0" data-testid={`nav-group-${group.id}`}>
          <SectionHeader title={<span id={`nav-group-${group.id}`}>{t(`hub.groups.${group.id}.title`)}</span>} description={t(`hub.groups.${group.id}.description`)} />
          <ListGroup label={t(`hub.groups.${group.id}.title`)} inset={false} className="mt-3">
            {group.items.map((item) => (
              <ListItem
                key={item.id}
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
    <section aria-labelledby="nav-recent" className="col-span-full min-w-0" data-testid="nav-recent">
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
            supporting={<span className="numerals">{astro.formatUtc(new Date(e.observedAt))}</span>}
            trailing={<span className="numerals text-right text-body text-numeral-fg">{entryResult(e, astro, t)}</span>}
            chevron
            onSelect={() => void navigate(logEntryPath(e.id))}
          />
        ))}
      </ListGroup>
    </section>
  )
}
