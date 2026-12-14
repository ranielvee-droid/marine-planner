import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { Button, Card, DateField, DisclaimerBanner, InlineNotice, KeyValue, PageContainer, SectionHeader, toast } from '@/design/components'
import { cn } from '@/design/cn'
import { reportError } from '@/data/platform/errorReporting'
import { ArrowDown, CircleAlert, FileText, ICON_SIZES, ICON_STROKE } from '@/design/icons'
import { REDUCED_MOTION_QUERY } from '@/design/motionTier'
import { formatYmdDisplay } from '@/design/dates'
import { todayYmd } from '@/domain/ymd'
import type { BodyPosition } from '@/lib/astro'

import { almanacCheckDates, exportAlmanacCheckPdf, type CheckDate, type CheckRow } from '../almanacCheck'
import { useAstro, type Astro } from '../astro'
import { useBodyName } from '../bodies'
import { ParsedField } from '../components/fields'
import { FigureIn } from '../components/figures'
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

function Th({ children, right = false, wrap = false }: { children: ReactNode; right?: boolean; wrap?: boolean }) {
  return (
    <th
      scope="col"
      className={cn('sticky top-0 bg-surface py-2 pr-3 text-label font-strong text-text-muted last:pr-0', wrap ? 'align-bottom' : 'whitespace-nowrap', right ? 'text-right' : 'text-left')}
    >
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
 * column heads. The five check dates are one tap away, and the check against the printed Nautical Almanac
 * is shipped here: the app's values at those dates with empty columns for the printed ones, and a printable
 * check sheet (the 0.2′ rule).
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

          <InlineNotice
            kind="info"
            title={t('almanac.check.title')}
            data-testid="nav-almanac-check-lead"
            action={
              <Button
                variant="ghost"
                trailingIcon={ArrowDown}
                onClick={() => {
                  const el = document.getElementById('almanac-check')
                  el?.scrollIntoView({ block: 'start', behavior: window.matchMedia(REDUCED_MOTION_QUERY).matches ? 'auto' : 'smooth' })
                }}
              >
                {t('almanac.check.goTo')}
              </Button>
            }
          >
            {t('almanac.check.lead')}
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
      <AlmanacCheck astro={astro} />
    </PageContainer>
  )
}

/** A blank cell to write the printed value in: a dashed rule, nothing for a screen reader to read. */
function Blank() {
  return (
    <td className="py-2 pr-3 align-bottom last:pr-0">
      <span aria-hidden className="block h-5 min-w-16 border-b border-dashed border-border-strong" />
    </td>
  )
}

/**
 * The check against the printed Nautical Almanac, in the app (owner's rule: 5 dates, within 0.2′): the
 * app's GHA (SHA for a star) and Dec at each check date, for the same bodies as the generated report, with
 * empty "Printed" columns; and the check sheet as a PDF to print and fill in by hand.
 */
function AlmanacCheck({ astro }: { astro: Astro }) {
  const { t, i18n } = useTranslation('navigation')
  const name = useBodyName(astro)
  const lang = i18n.language || 'en'
  const dates = useMemo(() => almanacCheckDates(astro), [astro])
  const [busy, setBusy] = useState(false)
  const rowName = (row: CheckRow): string => (row.id === 'aries' ? t('almanac.aries') : name(row.id))

  const print = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    const ymd = new Date().toISOString().slice(0, 10)
    try {
      const saved = await exportAlmanacCheckPdf(dates, { t, rowName, formatDate: (d) => formatYmdDisplay(d, lang), generatedOn: formatYmdDisplay(ymd, lang), stamp: ymd.replace(/-/g, '') })
      toast({ message: saved.downloaded ? t('export.downloaded', { name: saved.fileName }) : t('export.saved', { name: saved.fileName }), kind: 'success' })
    } catch (err) {
      reportError(err, { source: 'navigation.almanac.checkSheet' })
      toast({ message: t('export.failed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="almanac-check" className="mt-10 scroll-mt-6" data-testid="nav-almanac-check">
      <SectionHeader
        as="h3"
        title={<span id="almanac-check" className="scroll-mt-6">{t('almanac.check.title')}</span>}
        description={t('almanac.check.description')}
        action={
          <Button variant="secondary" leadingIcon={FileText} loading={busy} busyLabel={t('almanac.check.busy')} onClick={() => void print()} data-testid="nav-almanac-check-print">
            {t('almanac.check.print')}
          </Button>
        }
      />
      <div className="mt-4 grid grid-cols-1 items-start gap-6 expanded:grid-cols-2 wide:grid-cols-3" data-testid="nav-almanac-check-tables">
        {dates.map((d) => (
          <CheckTable key={d.date} check={d} rowName={rowName} lang={lang} />
        ))}
      </div>
      <p className="mt-3 flex items-start gap-1.5 text-label text-text-muted">
        <CircleAlert aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
        <span>
          {t('almanac.cautionNote')} {t('almanac.check.polarisNote')}
        </span>
      </p>
    </section>
  )
}

function CheckTable({ check, rowName, lang }: { check: CheckDate; rowName: (row: CheckRow) => string; lang: string }) {
  const { t } = useTranslation('navigation')
  const date = formatYmdDisplay(check.date, lang)
  const time = check.clock.slice(0, 5)
  const groupRow = (label: string) => (
    <tr className="border-t border-divider">
      <th scope="colgroup" colSpan={5} className="pt-3 pb-1 text-left text-label font-strong text-text-muted">
        {label}
      </th>
    </tr>
  )
  return (
    <Card padding="none" className="overflow-x-auto px-4 [overscroll-behavior-x:contain] medium:px-5" data-testid="nav-almanac-check-date" data-date={check.date}>
      <table className="w-full border-collapse">
        <caption className="pt-4 pb-2 text-left text-body-lg font-strong text-text">
          <FigureIn text={t('almanac.check.dateTitle', { date, time })} figure={[date, time]} />
        </caption>
        <thead>
          <tr className="border-b border-divider">
            <Th wrap>{t('almanac.check.colBody')}</Th>
            <Th right wrap>
              {t('almanac.check.colAppGha')}
            </Th>
            <Th right wrap>
              {t('almanac.check.colAppDec')}
            </Th>
            <Th wrap>{t('almanac.check.colPrintedGha')}</Th>
            <Th wrap>{t('almanac.check.colPrintedDec')}</Th>
          </tr>
        </thead>
        <tbody>
          {check.rows.map((row, i) => (
            <Fragment key={row.id}>
              {i === 0 ? groupRow(t('almanac.check.groupGha')) : row.angle === 'sha' && check.rows[i - 1]?.angle === 'gha' ? groupRow(t('almanac.check.groupSha')) : null}
              <tr data-body={row.id} className={cn(i > 0 && check.rows[i - 1]?.angle === row.angle && 'border-t border-divider')}>
                <th scope="row" className="py-2 pr-3 text-left text-body font-body whitespace-nowrap text-text">
                  <span className="inline-flex items-center gap-1.5">
                    {rowName(row)}
                    {row.caution ? (
                      <>
                        <CircleAlert aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-text" />
                        <span className="sr-only">{t('bodyPicker.caution')}</span>
                      </>
                    ) : null}
                  </span>
                </th>
                <Num>{row.hourAngle}</Num>
                <Num>{row.dec || '—'}</Num>
                <Blank />
                {row.dec ? <Blank /> : <td className="py-2 text-left text-body text-text-muted">—</td>}
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
    </Card>
  )
}
