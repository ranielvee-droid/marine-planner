import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { Button, Card, DateField, DisclaimerBanner, InlineNotice, KeyValue, PageContainer, SectionHeader } from '@/design/components'
import { cn } from '@/design/cn'
import { CircleAlert, ICON_SIZES, ICON_STROKE } from '@/design/icons'
import { formatYmdDisplay } from '@/design/dates'
import { todayYmd } from '@/domain/ymd'
import type { BodyPosition } from '@/lib/astro'

import { useAstro, type Astro } from '../astro'
import { useBodyName } from '../bodies'
import { ParsedField } from '../components/fields'
import { FieldRow } from '../components/inputs'
import { ToolSkeleton } from '../components/ToolLayout'
import { useDebounced, useNavSettings } from '../hooks'
import { ALMANAC_CHECK_DATES, isDemo } from '../model'
import { formatClock, parseClock } from '../parse'

export default function AlmanacScreen() {
  const astro = useAstro()
  if (!astro) return <ToolSkeleton testId="nav-almanac" />
  return <AlmanacTool astro={astro} />
}

function Th({ children, right = false }: { children: ReactNode; right?: boolean }) {
  return (
    <th scope="col" className={cn('sticky top-0 bg-surface py-2 pr-3 text-label font-strong whitespace-nowrap text-text-muted last:pr-0', right ? 'text-right' : 'text-left')}>
      {children}
    </th>
  )
}

function Num({ children }: { children: ReactNode }) {
  return <td className="numerals py-2 pr-3 text-right text-body whitespace-nowrap text-numeral-fg last:pr-0">{children}</td>
}

/**
 * The on-device almanac for a chosen UT: GHA and Dec of the Sun, Moon, planets and Aries; SHA and Dec of
 * the 57 stars and Polaris; SD, HP and the equation of time. Figures mono and right-aligned, units in the
 * column heads. The five check dates of docs/navigation/almanac-check.md are one tap away for the 0.2′
 * comparison with the printed Nautical Almanac.
 */
export function AlmanacTool({ astro }: { astro: Astro }) {
  const { t, i18n } = useTranslation('navigation')
  const { nav } = useNavSettings()
  const location = useLocation()
  const name = useBodyName(astro)
  const [start] = useState(() => {
    if (isDemo(location.search)) return ALMANAC_CHECK_DATES[2] ?? { date: todayYmd(new Date(), 'utc'), clock: '12:00:00' }
    const now = new Date()
    return { date: todayYmd(now, 'utc'), clock: formatClock(now.getUTCHours() * 3600 + now.getUTCMinutes() * 60) }
  })
  const [date, setDate] = useState<string | null>(start.date)
  const [clock, setClock] = useState(start.clock)
  const input = useDebounced(useMemo(() => ({ date, clock }), [date, clock]))

  const page = useMemo(() => {
    const c = parseClock(input.clock)
    if (!input.date || !c.ok) return null
    const utc = new Date(Date.parse(`${input.date}T00:00:00Z`) + c.value * 1000)
    if (Number.isNaN(utc.getTime())) return null
    try {
      return astro.almanacPage(utc, nav.dut1Seconds ? { dut1Seconds: nav.dut1Seconds } : {})
    } catch {
      return null
    }
  }, [astro, input, nav.dut1Seconds])

  const bodies: BodyPosition[] = page ? [page.sun, page.moon, page.planets.venus, page.planets.mars, page.planets.jupiter, page.planets.saturn] : []
  const stars = page ? [...page.stars].sort((a, b) => (a.starNo === 0 ? 99 : (a.starNo ?? 99)) - (b.starNo === 0 ? 99 : (b.starNo ?? 99))) : []
  const mp = page ? page.equationOfTime.meridianPassageHoursUt : 0
  const mpText = page ? formatClock(Math.round(((mp % 24) + 24) % 24 * 60) * 60).slice(0, 5) : ''

  return (
    <PageContainer variant="dashboard" data-testid="nav-almanac">
      <DisclaimerBanner data-testid="nav-disclaimer" className="max-w-3xl" />
      <div className="mt-6 grid grid-cols-1 items-start gap-8 expanded:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] expanded:gap-10">
        <div className="flex min-w-0 flex-col gap-6">
          <section className="flex flex-col gap-4">
            <h3 className="text-title font-strong text-text">{t('almanac.timeTitle')}</h3>
            <FieldRow>
              <DateField label={t('almanac.date')} value={date} onChange={setDate} quick={['today']} today={todayYmd(new Date(), 'utc')} />
              <ParsedField label={t('almanac.ut')} value={clock} onChange={setClock} parse={parseClock} field="clock" format={formatClock} testId="nav-almanac-clock" />
            </FieldRow>
            <div className="flex flex-col gap-2">
              <span className="text-label font-strong text-text-muted">{t('almanac.checkDates')}</span>
              <div className="grid grid-cols-2 gap-2 medium:flex medium:flex-wrap" data-testid="nav-almanac-check-dates">
                {ALMANAC_CHECK_DATES.map((d) => (
                  <Button
                    key={d.date}
                    variant="secondary"
                    onClick={() => {
                      setDate(d.date)
                      setClock(d.clock)
                    }}
                  >
                    <span className="numerals">
                      {formatYmdDisplay(d.date, i18n.language || 'en')} {d.clock.slice(0, 5)}
                    </span>
                  </Button>
                ))}
              </div>
            </div>
            <p className="text-body text-text" data-testid="nav-utc-used">
              {page ? (
                <>
                  {t('time.utcUsed')} <span className="numerals text-numeral-fg">{astro.formatUtc(page.time.utc)}</span>
                </>
              ) : (
                <span className="text-text-muted">{t('almanac.pending')}</span>
              )}
            </p>
          </section>

          <InlineNotice kind="info" title={t('almanac.checkTitle')} data-testid="nav-almanac-check">
            <p>{t('almanac.checkBody')}</p>
            <p className="mt-1">
              {t('almanac.checkDoc')}
              <code className="numerals mt-1 block [overflow-wrap:anywhere]">docs/navigation/almanac-check.md</code>
            </p>
          </InlineNotice>

          {page ? (
            <>
              <section aria-labelledby="almanac-bodies">
                <SectionHeader as="h3" title={<span id="almanac-bodies">{t('almanac.bodiesTitle')}</span>} />
                <Card padding="none" className="overflow-x-auto px-4 [overscroll-behavior-x:contain] medium:px-5">
                  <table className="w-full border-collapse" data-testid="nav-almanac-bodies">
                    <thead>
                      <tr className="border-b border-divider">
                        <Th>{t('almanac.colBody')}</Th>
                        <Th right>{t('almanac.colGha')}</Th>
                        <Th right>{t('almanac.colDec')}</Th>
                        <Th right>{t('almanac.colSd')}</Th>
                        <Th right>{t('almanac.colHp')}</Th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr data-body="aries">
                        <th scope="row" className="py-2 pr-3 text-left text-body font-body text-text">
                          {t('almanac.aries')}
                        </th>
                        <Num>{astro.formatHourAngle(page.ghaAries)}</Num>
                        <Num>—</Num>
                        <Num>—</Num>
                        <Num>—</Num>
                      </tr>
                      {bodies.map((b) => (
                        <tr key={b.body} data-body={b.body} className="border-t border-divider">
                          <th scope="row" className="py-2 pr-3 text-left text-body font-body text-text">
                            {name(b.body)}
                          </th>
                          <Num>{astro.formatHourAngle(b.gha)}</Num>
                          <Num>{astro.formatDec(b.dec)}</Num>
                          <Num>{b.sdMin !== undefined ? b.sdMin.toFixed(1) : '—'}</Num>
                          <Num>{b.hpMin !== undefined ? b.hpMin.toFixed(1) : '—'}</Num>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              </section>
              <KeyValue
                layout="inline"
                width="full"
                data-testid="nav-almanac-facts"
                rows={[
                  { label: t('almanac.eot'), value: astro.formatEquationOfTime(page.equationOfTime.minutes), numeric: true, id: 'eot' },
                  { label: t('almanac.meridianPassage'), value: mpText, numeric: true, id: 'mp' },
                  { label: t('almanac.deltaT'), value: `${page.time.deltaT.toFixed(1)} s`, numeric: true, id: 'dt' },
                  { label: t('almanac.dut1'), value: `${nav.dut1Seconds.toFixed(1)} s`, numeric: true, id: 'dut1' },
                ]}
              />
            </>
          ) : null}
        </div>

        {page ? (
          <section aria-labelledby="almanac-stars" className="min-w-0">
            <SectionHeader as="h3" title={<span id="almanac-stars">{t('almanac.starsTitle')}</span>} description={t('almanac.starsDescription')} />
            <Card padding="none" className="overflow-x-auto px-4 [overscroll-behavior-x:contain] medium:px-5">
              <table className="w-full border-collapse" data-testid="nav-almanac-stars">
                <thead>
                  <tr className="border-b border-divider">
                    <Th right>{t('almanac.colNo')}</Th>
                    <Th>{t('almanac.colStar')}</Th>
                    <Th right>{t('almanac.colSha')}</Th>
                    <Th right>{t('almanac.colDec')}</Th>
                    <Th right>{t('almanac.colMag')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {stars.map((s, i) => (
                    <tr key={s.body} data-body={s.body} className={i > 0 ? 'border-t border-divider' : undefined}>
                      <Num>{s.starNo ? s.starNo : ''}</Num>
                      <th scope="row" className="py-2 pr-3 text-left text-body font-body text-text">
                        <span className="inline-flex items-center gap-1.5">
                          {s.name}
                          {s.caution ? (
                            <>
                              <CircleAlert aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-text" />
                              <span className="sr-only">{t('bodyPicker.caution')}</span>
                            </>
                          ) : null}
                        </span>
                      </th>
                      <Num>{astro.formatHourAngle(s.sha)}</Num>
                      <Num>{astro.formatDec(s.dec)}</Num>
                      <Num>{s.mag !== undefined ? s.mag.toFixed(1) : ''}</Num>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <p className="mt-2 flex items-start gap-1.5 text-label text-text-muted">
              <CircleAlert aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
              <span>{t('almanac.cautionNote')}</span>
            </p>
          </section>
        ) : null}
      </div>
    </PageContainer>
  )
}
