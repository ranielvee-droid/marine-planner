import { Suspense, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation, useNavigate } from 'react-router'

import { useSettings } from '@/app/providers'
import { PanelLayout } from '@/app/shell/PanelLayout'
import { usePanelCapacity } from '@/app/shell/panels'
import { Button, Card, InlineNotice, ListGroup, ListItem, SectionHeader, Skeleton } from '@/design/components'
import { RotateCcw } from '@/design/icons'
import { todayYmd } from '@/lib/dates'

import { ME_SECTIONS, sectionForPath } from './sections'
import { useMeData, type MeContext } from './useMeData'

export interface MeLayoutProps {
  /** Autosave debounce (tests pass 0). */
  autosaveDelay?: number
}

/**
 * The Me section frame (rendered inside the shell's MeGate). Phone: each route is one screen
 * (`/me` is the hub of cards). Tablet: the sections list on the left, the selected section on the
 * right (PanelLayout). The data is read once here and handed to the sections as outlet context.
 */
export default function MeLayout({ autosaveDelay }: MeLayoutProps = {}) {
  const { t, i18n } = useTranslation('me')
  const { settings } = useSettings()
  const capacity = usePanelCapacity()
  const location = useLocation()
  const navigate = useNavigate()
  const { load, reload, patch } = useMeData()
  const today = todayYmd(settings.time.zoneOffsetMinutes)
  const language = i18n.language
  const besideList = capacity > 1
  const section = sectionForPath(location.pathname)

  const context = useMemo<MeContext | null>(
    () => (load.state === 'ready' ? { data: load.data, reload, patch, today, language, autosaveDelay, besideList } : null),
    [load, reload, patch, today, language, autosaveDelay, besideList],
  )

  const nav = (
    <nav aria-labelledby="me-sections-title" className="flex flex-col gap-3 p-4 medium:p-6" data-testid="me-sections">
      <SectionHeader as="h2" title={<span id="me-sections-title">{t('sections.title')}</span>} />
      <ListGroup label={t('sections.title')}>
        {ME_SECTIONS.map((s) => (
          <ListItem
            key={s.id}
            leadingIcon={s.icon}
            title={t(`sections.${s.key}.title`)}
            supporting={t(`sections.${s.key}.supporting`)}
            selected={s.id === section}
            aria-current={s.id === section ? 'page' : undefined}
            chevron={s.id !== section}
            onSelect={() => void navigate(s.path)}
            data-testid={`me-section-${s.id}`}
          />
        ))}
      </ListGroup>
    </nav>
  )

  let detail
  if (load.state === 'loading') detail = <MeSkeleton />
  else if (load.state === 'error' || !context) {
    detail = (
      <div className="p-4 medium:p-6">
        <InlineNotice
          kind="error"
          action={
            <Button variant="ghost" leadingIcon={RotateCcw} onClick={reload}>
              {t('retry')}
            </Button>
          }
        >
          {t('loadError')}
        </InlineNotice>
      </div>
    )
  } else {
    detail = (
      <Suspense fallback={<MeSkeleton />}>
        <Outlet context={context} />
      </Suspense>
    )
  }

  if (!besideList) return detail
  return <PanelLayout list={nav} detail={detail} />
}

function MeSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-4 medium:p-6" aria-hidden data-testid="me-loading">
      <Card className="flex flex-col gap-4">
        <Skeleton width="30%" height={28} />
        <Skeleton height={56} />
        <Skeleton height={56} />
      </Card>
    </div>
  )
}
