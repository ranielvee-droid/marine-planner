import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { HeroCard, Readout } from '@/design/components'

import { clockText, momentLabel, useBreachText, useHours } from './format'
import { type RestNow, restNowState, shipClock } from './model'
import { NowStatus } from './parts'

export interface RestHeroProps {
  status: RestNow
  now: number
  offsetMinutes: number
  /** What to do when the last 24 h are not recorded. */
  action?: ReactNode
}

/** The answer the officer opens the screen for: how long can I work on from now, and what is coming. */
export function RestHero({ status, now, offsetMinutes, action }: RestHeroProps) {
  const { t, i18n } = useTranslation('rest')
  const hours = useHours()
  const broken = useBreachText()
  const state = restNowState(status, now)
  const { stop, last24, last7, ahead } = status
  const sum = ({ rest, unknown }: { rest: number; unknown: number }): string => (unknown > 0 ? t('hero.atLeast', { hours: hours(rest) }) : hours(rest))
  const facts = (
    <dl className="m-0 mt-4 grid grid-cols-2 gap-x-4 border-t border-divider pt-3">
      {[
        { id: 'day', label: t('hero.last24'), value: sum(last24) },
        { id: 'week', label: t('hero.last7'), value: sum(last7) },
      ].map((fact) => (
        <div key={fact.id} className="flex min-w-0 flex-col-reverse justify-end">
          <dt className="text-label text-on-hero-muted">{fact.label}</dt>
          <dd className="numerals m-0 text-body-lg font-strong">{fact.value}</dd>
        </div>
      ))}
    </dl>
  )

  if (stop.state === 'unknown') {
    return (
      <HeroCard aria-labelledby="rest-hero-title" data-testid="rest-hero" data-state={state}>
        <h2 id="rest-hero-title" className="max-w-[18ch] text-title font-figure-display text-balance">
          {t(state === 'start' ? 'hero.startTitle' : 'hero.unknownTitle')}
        </h2>
        <p className="mt-1 max-w-[52ch] text-body text-on-hero-muted">{t(state === 'start' ? 'hero.startBody' : 'hero.unknownBody')}</p>
        {action ? <div className="mt-4">{action}</div> : null}
      </HeroCard>
    )
  }
  if (stop.state === 'breached') {
    return (
      <HeroCard aria-labelledby="rest-hero-title" data-testid="rest-hero" data-state={state}>
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <h2 id="rest-hero-title" className="text-headline font-figure-display">
            {t('hero.restNow')}
          </h2>
          <NowStatus state={state} />
        </div>
        <p className="mt-1 max-w-[52ch] text-body text-on-hero-muted">{t('hero.brokenNow', { what: broken(stop.rule) })}</p>
        {facts}
      </HeroCard>
    )
  }
  const immediate = stop.at <= now
  const when = shipClock(stop.at, offsetMinutes)
  const tomorrow = when.day !== shipClock(now, offsetMinutes).day
  return (
    <HeroCard aria-label={t('title')} data-testid="rest-hero" data-state={state}>
      <Readout
        value={immediate ? t('hero.now') : clockText(stop.at, offsetMinutes)}
        qualifier={!immediate && tomorrow ? t('hero.tomorrow') : undefined}
        label={t(immediate ? 'hero.noWorkNow' : 'hero.stopBy')}
        status={state === 'ok' ? undefined : <NowStatus state={state} />}
        data-testid="rest-stop-by"
      />
      <p className="mt-1.5 max-w-[52ch] text-body text-on-hero-muted">{t(immediate ? 'hero.whyNow' : 'hero.why', { what: broken(stop.rule) })}</p>
      {stop.weekKnown ? null : <p className="mt-1.5 max-w-[52ch] text-label text-on-hero-muted">{t('hero.weekUnknown')}</p>}
      {facts}
      {ahead ? (
        <p className="mt-3 border-t border-divider pt-3 text-body text-on-hero" data-testid="rest-ahead">
          {t('hero.ahead', { when: momentLabel(ahead.at, offsetMinutes, i18n.language), what: broken(ahead.rule) })}
        </p>
      ) : null}
    </HeroCard>
  )
}
