import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Button, Card, CardHeader, CardTitle, Figures, InlineNotice, Readout, Skeleton } from '@/design/components'
import { cn } from '@/design/cn'
import { BedDouble, RotateCcw } from '@/design/icons'
import { clockText, momentLabel, useBreachText, useHours } from '@/features/rest/format'
import { REST_BASE, shipClock } from '@/features/rest/model'
import { NowStatus } from '@/features/rest/parts'
import { useRestNow } from '@/features/rest/useRestNow'

/** Rest hours on Home: the latest time to stop work, the rest behind you, and the breach ahead if there is one. */
export const RestCard = memo(function RestCard({ className }: { className?: string }) {
  const { t, i18n } = useTranslation('rest')
  const navigate = useNavigate()
  const hours = useHours()
  const broken = useBreachText()
  const { load, reload, view } = useRestNow()
  if (load === 'loading') return <Skeleton height={176} className="rounded-card" />
  const open = (): void => void navigate(REST_BASE)
  const header = (
    <CardHeader>
      <div className="flex min-h-8 items-center justify-between gap-3">
        <CardTitle id="home-rest-title" as="h2">
          {t('title')}
        </CardTitle>
        {view ? <NowStatus state={view.state} /> : null}
      </div>
    </CardHeader>
  )
  if (load === 'error') {
    return (
      <Card as="section" aria-labelledby="home-rest-title" data-testid="home-rest" className={cn('flex flex-col gap-3', className)}>
        {header}
        <InlineNotice
          kind="error"
          action={
            <Button variant="ghost" leadingIcon={RotateCcw} onClick={reload}>
              {t('screen.retry')}
            </Button>
          }
        >
          {t('screen.loadError')}
        </InlineNotice>
      </Card>
    )
  }
  const stop = view?.status.stop
  const start = !view || view.state === 'start' || view.state === 'unknown'
  if (start || !stop || stop.state === 'unknown') {
    return (
      <Card as="section" aria-labelledby="home-rest-title" data-testid="home-rest" data-state={view?.state ?? 'none'} className={cn('flex flex-col gap-3', className)}>
        {header}
        <p className="text-body text-text-muted">{t(view?.state === 'unknown' ? 'home.unknown' : 'home.start')}</p>
        <div>
          <Button variant="tonal" leadingIcon={BedDouble} onClick={open} data-testid="home-rest-open">
            {t(view?.state === 'unknown' ? 'home.record' : 'home.begin')}
          </Button>
        </div>
      </Card>
    )
  }
  const { status, now, offsetMinutes } = view
  const breached = stop.state === 'breached'
  const immediate = !breached && stop.at <= now
  const tomorrow = !breached && !immediate && shipClock(stop.at, offsetMinutes).day !== shipClock(now, offsetMinutes).day
  return (
    <Card as="section" interactive onClick={open} aria-labelledby="home-rest-title" data-testid="home-rest" data-state={view.state} className={cn('flex flex-col gap-3', className)}>
      {header}
      {breached ? (
        <p className="text-body text-text">
          <span className="font-strong">{t('hero.restNow')}. </span>
          {t('hero.brokenNow', { what: broken(stop.rule) })}
        </p>
      ) : (
        <Readout size="l" value={immediate ? t('hero.now') : clockText(stop.at, offsetMinutes)} qualifier={tomorrow ? t('hero.tomorrow') : undefined} label={t(immediate ? 'hero.noWorkNow' : 'hero.stopBy')} />
      )}
      <p className="text-label text-text-muted">
        <Figures text={t('home.rest', { day: hours(status.last24.rest), week: hours(status.last7.rest) })} />
      </p>
      {status.ahead && !breached ? <p className="text-body text-text">{t('home.ahead', { when: momentLabel(status.ahead.at, offsetMinutes, i18n.language), what: broken(status.ahead.rule) })}</p> : null}
    </Card>
  )
})
