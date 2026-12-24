import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { useDb } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { listNavLog } from '@/data/repositories/navLog'
import { Button, Checkbox, EmptyState, FactList, IconButton, ListGroup, ListItem, Segmented, Sheet, Toggle, toast } from '@/design/components'
import type { NavLogEntry } from '@/domain/types'
import { todayYmd } from '@/domain/ymd'
import { FileText, Plus, Telescope, Trash2 } from '@/design/icons'
import { newId } from '@/domain/ids'
import type { BodyId, Limb } from '@/lib/astro'

import { useAstro, type Astro } from '../astro'
import { computeFix, limbFor, readSightRecord, sightInputFromRecord, type FixSight, type SightRecord } from '../calc'
import { BodyPicker } from '../components/BodyPicker'
import { useBodyName } from '../bodies'
import { AngleField, ParsedField } from '../components/fields'
import { FieldRow, FormGroup, ObservationFields, PositionFields, TimeFields } from '../components/inputs'
import { FixPlot } from '../components/plots'
import { FigureIn } from '../components/figures'
import { PositionReadout, ResultPanel } from '../components/result'
import { type ResultState } from '../working'
import { ToolLayout, ToolSkeleton } from '../components/ToolLayout'
import { useDebounced, useNavSettings, useSaveToLog } from '../hooks'
import {
  combine,
  demoPosition,
  initialObservation,
  initialPosition,
  initialTime,
  lonOrNull,
  resolveObservation,
  resolvePosition,
  resolveTime,
  type InputKey,
  type ObservationState,
  type PositionState,
  type TimeState,
} from '../inputs'
import { DEMO, isDemo } from '../model'
import { formatZoneDescription, parseAngle, parseBearing, parseNumber } from '../parse'
import { useIncompleteText } from '../working'

export default function FixToolScreen() {
  const astro = useAstro()
  if (!astro) return <ToolSkeleton testId="nav-fix" />
  return <FixTool astro={astro} />
}

function demoSights(astro: Astro, dut1Seconds: number): FixSight[] {
  const d = DEMO.fix
  const utc = new Date(`${d.date}T${d.clock}Z`).toISOString()
  const lat = parseAngle(d.lat.text, 'lat')
  const lon = parseAngle(d.lon.text, 'lon')
  const dr = { lat: lat.ok ? lat.value.deg : 0, lon: lon.ok ? -lon.value.deg : 0 }
  return d.sights.map((s) => {
    const hs = parseAngle(s.hs, 'alt')
    return {
      source: 'new',
      id: newId(),
      record: {
        body: s.body as BodyId,
        utc,
        dr,
        hs: hs.ok ? hs.value.deg : 0,
        limb: limbFor(astro, s.body as BodyId, 'lower'),
        heightOfEyeM: Number(d.heightOfEyeM),
        indexErrorMin: Number(d.indexErrorMin),
        temperatureC: 10,
        pressureHPa: 1010,
        dut1Seconds,
      },
    }
  })
}

/** Fix from two or more sights (saved in the log or entered here), with an optional running fix. */
export function FixTool({ astro }: { astro: Astro }) {
  const { t } = useTranslation('navigation')
  const db = useDb()
  const { nav, remember, zoneOffsetMinutes } = useNavSettings()
  const location = useLocation()
  const save = useSaveToLog()
  const bodyName = useBodyName(astro)
  const incompleteText = useIncompleteText()
  const [demo] = useState(() => isDemo(location.search))

  const [sights, setSights] = useState<FixSight[]>(() => (demo ? demoSights(astro, nav.dut1Seconds) : []))
  const [running, setRunning] = useState(false)
  const [course, setCourse] = useState('')
  const [speed, setSpeed] = useState('')
  const [pos, setPos] = useState<PositionState>(() => (demo ? demoPosition(DEMO.fix.lat, DEMO.fix.lon, astro.formatDM) : initialPosition(nav, (d) => astro.formatDM(d))))
  const [obs, setObs] = useState<ObservationState>(() => (demo ? { ...initialObservation(nav), hoe: DEMO.fix.heightOfEyeM, ie: DEMO.fix.indexErrorMin } : initialObservation(nav)))

  // The sheet for a new sight.
  const [adding, setAdding] = useState(false)
  const [newBody, setNewBody] = useState<BodyId | null>(null)
  const [newLimb, setNewLimb] = useState<Limb>('lower')
  const [newHs, setNewHs] = useState('')
  const [newTime, setNewTime] = useState<TimeState>(() => initialTime(nav, zoneOffsetMinutes, todayYmd(new Date(), 'utc'), formatZoneDescription))
  const [addMissing, setAddMissing] = useState<InputKey[] | null>(null)
  const [addError, setAddError] = useState<string | null>(null)

  // The sheet of saved sights.
  const [picking, setPicking] = useState(false)
  const [saved, setSaved] = useState<NavLogEntry[] | null>(null)
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  useEffect(() => {
    if (!picking) return
    let alive = true
    listNavLog(db, { kind: 'sight', limit: 200 })
      .then((rows) => alive && setSaved(rows))
      .catch((err: unknown) => {
        reportError(err, { source: 'navigation.fix.saved' })
        if (alive) setSaved([])
      })
    return () => {
      alive = false
    }
  }, [db, picking])

  const form = useDebounced(useMemo(() => ({ sights, running, course, speed }), [sights, running, course, speed]))
  const calc = useMemo(() => computeFix(astro, form), [astro, form])
  const ready = calc.status === 'ready' ? calc : null
  const fix = ready?.fix
  const state: ResultState = calc.status === 'ready' ? { status: 'ready' } : calc.status === 'error' ? { status: 'error', message: calc.message } : { status: 'incomplete', missing: calc.missing }

  const addSight = (): void => {
    const lon = lonOrNull(pos)
    const hs = parseAngle(newHs, 'alt')
    const all = combine<{ body: BodyId; time: { utc: Date }; dr: { lat: number; lon: number }; obs: { heightOfEyeM: number; indexErrorMin: number; temperatureC: number; pressureHPa: number }; hs: number }>({
      body: newBody ? { ok: true, value: newBody } : { ok: false, missing: ['body'] },
      time: resolveTime(newTime, astro, lon),
      dr: resolvePosition(pos),
      obs: resolveObservation(obs),
      hs: hs.ok ? { ok: true, value: hs.value.deg } : { ok: false, missing: ['hs'] },
    })
    if (!all.ok) {
      setAddMissing(all.missing)
      return
    }
    const record: SightRecord = {
      body: all.value.body,
      utc: all.value.time.utc.toISOString(),
      dr: all.value.dr,
      hs: all.value.hs,
      limb: limbFor(astro, all.value.body, newLimb),
      ...all.value.obs,
      dut1Seconds: nav.dut1Seconds,
    }
    setAddMissing(null)
    try {
      astro.reduceSight(sightInputFromRecord(record))
    } catch (err) {
      setAddError(err instanceof Error ? err.message : String(err))
      return
    }
    setAddError(null)
    setSights((prev) => [...prev, { source: 'new', id: newId(), record }])
    setAdding(false)
    setNewHs('')
  }

  const addChosen = (): void => {
    if (chosen.size === 0) {
      toast({ message: t('fix.chooseOne'), kind: 'info' })
      return
    }
    const rows = (saved ?? []).filter((e) => chosen.has(e.id))
    const add: FixSight[] = []
    for (const e of rows) {
      const record = readSightRecord(e.inputs)
      if (record && !sights.some((s) => s.id === e.id)) add.push({ source: 'log', id: e.id, record })
    }
    setSights((prev) => [...prev, ...add])
    setChosen(new Set())
    setPicking(false)
  }

  const rememberDr = (): void => {
    const p = resolvePosition(pos)
    if (p.ok) remember({ lastDr: p.value })
  }

  const local = (p: { lat: number; lon: number }) => {
    if (!fix) return { e: 0, n: 0 }
    const dLon = ((p.lon - fix.position.lon + 540) % 360) - 180
    return { e: dLon * 60 * Math.cos(((p.lat + fix.position.lat) / 2) * (Math.PI / 180)), n: (p.lat - fix.position.lat) * 60 }
  }
  const lastDr = sights.length ? sights.reduce((a, b) => (Date.parse(b.record.utc) > Date.parse(a.record.utc) ? b : a)).record.dr : null

  const sightRow = (s: FixSight, index: number) => {
    const name = bodyName(s.record.body)
    return (
      <ListItem
        key={s.id}
        title={
          <span>
            <span className="numerals mr-2 text-text-muted">{index + 1}</span>
            {name}
          </span>
        }
        supporting={
          <FactList
            facts={[
              { value: astro.formatUtc(new Date(s.record.utc)).replace(/ /g, '\u00A0'), numeric: true },
              { label: 'Hs', value: astro.formatDM(s.record.hs).replace(/ /g, '\u00A0'), numeric: true },
            ]}
          />
        }
        trailing={
          <IconButton
            icon={Trash2}
            label={t('fix.removeSight', { name })}
            onClick={() => setSights((prev) => prev.filter((x) => x.id !== s.id))}
            data-testid="nav-fix-remove"
          />
        }
        data-testid="nav-fix-sight"
        data-source={s.source}
      />
    )
  }

  return (
    <ToolLayout
      testId="nav-fix"
      form={
        <>
          <FormGroup plain title={t('fix.sightsTitle')} description={t('fix.sightsDescription')} testId="nav-fix-sights">
            {sights.length ? (
              <ListGroup label={t('fix.sightsTitle')} inset={false}>
                {sights.map(sightRow)}
              </ListGroup>
            ) : (
              <EmptyState icon={Telescope} title={t('fix.emptyTitle')} body={t('fix.emptyBody')} headingLevel={4} className="py-4" />
            )}
            <div className="flex flex-wrap gap-3">
              <Button variant="tonal" leadingIcon={Plus} onClick={() => setAdding(true)} data-testid="nav-fix-add">
                {t('fix.addSight')}
              </Button>
              <Button variant="secondary" leadingIcon={FileText} onClick={() => setPicking(true)} data-testid="nav-fix-from-log">
                {t('fix.addFromLog')}
              </Button>
            </div>
          </FormGroup>
          <PositionFields astro={astro} state={pos} onChange={(patch) => setPos((prev) => ({ ...prev, ...patch }))} title={t('position.drTitle')} description={t('fix.drDescription')} onCommit={rememberDr} />
          <ObservationFields state={obs} onChange={(patch) => setObs((prev) => ({ ...prev, ...patch }))} onRemember={remember} title={t('fix.sextantTitle')} />
          <FormGroup title={t('fix.runTitle')}>
            <Toggle checked={running} onChange={setRunning} label={t('fix.running')} description={t('fix.runningHint')} />
            {running ? (
              <FieldRow>
                <ParsedField label={t('fix.course')} value={course} onChange={setCourse} parse={parseBearing} field="course" unit="°" format={(v) => v.toFixed(0).padStart(3, '0')} testId="nav-course" />
                <ParsedField
                  label={t('fix.speed')}
                  value={speed}
                  onChange={setSpeed}
                  parse={(text) => parseNumber(text, { min: 0, max: 60, unit: /\s*(kn|kts?|knots)$/i })}
                  field="speed"
                  unit="kn"
                  testId="nav-speed"
                />
              </FieldRow>
            ) : null}
          </FormGroup>
          <Sheet
            open={adding}
            onClose={() => setAdding(false)}
            title={t('fix.addSightTitle')}
            actions={
              <Button variant="primary" leadingIcon={Plus} onClick={addSight} data-testid="nav-fix-add-confirm">
                {t('fix.addSightConfirm')}
              </Button>
            }
          >
            <div className="flex flex-col gap-6 pb-2">
              <BodyPicker astro={astro} label={t('fields.body')} value={newBody} onChange={setNewBody} testId="nav-fix-body" />
              {newBody && (astro.bodyKind(newBody) === 'sun' || astro.bodyKind(newBody) === 'moon') ? (
                <Segmented
                  label={t('fields.limb')}
                  fullWidth
                  options={[
                    { value: 'lower', label: t('fields.lowerLimb') },
                    { value: 'upper', label: t('fields.upperLimb') },
                  ]}
                  value={newLimb === 'upper' ? 'upper' : 'lower'}
                  onChange={setNewLimb}
                />
              ) : null}
              <TimeFields state={newTime} onChange={(patch) => setNewTime((prev) => ({ ...prev, ...patch }))} lon={lonOrNull(pos)} utcText={null} testId="nav-fix-time" />
              <AngleField label={t('fields.hs')} kind="alt" value={newHs} onChange={setNewHs} formatDM={(d) => astro.formatDM(d)} placeholder={t('fields.hsPlaceholder')} testId="nav-fix-hs" />
              <p className="text-label text-text-muted">{t('fix.addSightNote')}</p>
              {addError ? (
                <p role="alert" className="text-body text-status-overdue-fg">
                  {addError}
                </p>
              ) : null}
              {addMissing && addMissing.length ? (
                <p role="alert" className="text-body text-status-overdue-fg">
                  {incompleteText(addMissing)}
                </p>
              ) : null}
            </div>
          </Sheet>
          <Sheet
            open={picking}
            onClose={() => setPicking(false)}
            title={t('fix.fromLogTitle')}
            actions={
              <Button variant="primary" leadingIcon={Plus} onClick={addChosen} data-testid="nav-fix-from-log-confirm">
                {t('fix.addChosen', { count: chosen.size })}
              </Button>
            }
          >
            <div className="flex flex-col gap-2 pb-2" data-testid="nav-fix-log-sheet">
              {saved === null ? <p className="text-body text-text-muted">{t('result.loading')}</p> : null}
              {saved && saved.length === 0 ? <p className="text-body text-text-muted">{t('fix.noSaved')}</p> : null}
              {(saved ?? []).map((e) => {
                const record = readSightRecord(e.inputs)
                if (!record) return null
                const already = sights.some((s) => s.id === e.id)
                return (
                  <Checkbox
                    key={e.id}
                    checked={already || chosen.has(e.id)}
                    disabled={already}
                    onChange={(on) =>
                      setChosen((prev) => {
                        const next = new Set(prev)
                        if (on) next.add(e.id)
                        else next.delete(e.id)
                        return next
                      })
                    }
                    label={bodyName(record.body)}
                    description={
                      <FactList
                        facts={[
                          { value: astro.formatUtc(new Date(record.utc)), numeric: true },
                          { label: 'Hs', value: astro.formatDM(record.hs).replace(/ /g, '\u00A0'), numeric: true },
                        ]}
                      />
                    }
                  />
                )
              })}
            </div>
          </Sheet>
        </>
      }
      result={
        <ResultPanel
          testId="nav-fix-result"
          state={state}
          label={t('fix.position')}
          stripFigure={fix ? `${astro.formatLat(fix.position.lat)}  ${astro.formatLon(fix.position.lon)}` : undefined}
          figure={
            fix && ready ? (
              <PositionReadout
                lat={astro.formatLat(fix.position.lat)}
                lon={astro.formatLon(fix.position.lon)}
                label={running ? t('fix.runningPosition') : t('fix.position')}
                meta={<FigureIn text={t('fix.meta', { count: sights.length, time: astro.formatUtc(ready.fixUtc) })} figure={astro.formatUtc(ready.fixUtc)} />}
                testId="nav-fix-readout"
              />
            ) : undefined
          }
          facts={
            fix
              ? [
                  {
                    label: sights.length === 2 ? t('fix.angleOfCut') : t('fix.anglesOfCut'),
                    value: sights.length === 2 ? `${fix.minAngleOfCutDeg.toFixed(0)}°` : `${fix.minAngleOfCutDeg.toFixed(0)}° / ${fix.maxAngleOfCutDeg.toFixed(0)}°`,
                    numeric: true,
                    id: 'cut',
                  },
                  {
                    label: fix.ellipse.basis === 'assumed' ? t('fix.ellipseAssumed') : t('fix.ellipse'),
                    value: `${fix.ellipse.semiMajorNm.toFixed(2)} × ${fix.ellipse.semiMinorNm.toFixed(2)} nm`,
                    numeric: true,
                    id: 'ellipse',
                  },
                  { label: t('fix.ellipseAxis'), value: astro.formatBearing(fix.ellipse.orientationDeg, 0), numeric: true, id: 'axis' },
                  ...(sights.length >= 3 ? [{ label: t('fix.rms'), value: `${fix.rmsNm.toFixed(2)} nm`, numeric: true, id: 'rms' }] : []),
                ]
              : undefined
          }
          warnings={fix?.warnings}
          steps={ready?.working}
          resultKey={ready ? JSON.stringify(form) : undefined}
          data={fix ? { lat: fix.position.lat.toFixed(5), lon: fix.position.lon.toFixed(5), cut: fix.maxAngleOfCutDeg.toFixed(1) } : undefined}
          onSave={async () => {
            if (!ready || !fix) return false
            return save({
              kind: 'fix',
              observedAt: ready.fixUtc.toISOString(),
              lat: fix.position.lat,
              lon: fix.position.lon,
              body: null,
              inputs: { sights: sights.map((s) => ({ source: s.source, ...(s.source === 'log' ? { entryId: s.id } : {}), ...s.record })), running, course, speed, lineSigmaNm: 1 },
              results: {
                lat: fix.position.lat,
                lon: fix.position.lon,
                lines: sights.length,
                minAngleOfCutDeg: fix.minAngleOfCutDeg,
                maxAngleOfCutDeg: fix.maxAngleOfCutDeg,
                semiMajorNm: fix.ellipse.semiMajorNm,
                semiMinorNm: fix.ellipse.semiMinorNm,
                ellipseOrientationDeg: fix.ellipse.orientationDeg,
                ellipseBasis: fix.ellipse.basis,
                rmsNm: fix.rmsNm,
                running,
              },
              steps: ready.working,
              warnings: fix.warnings,
            })
          }}
        >
          {fix ? (
            <div className="overflow-x-auto [overscroll-behavior-x:contain]">
              <table className="w-full border-collapse" data-testid="nav-fix-residuals">
                <caption className="pb-2 text-left text-label font-strong text-text-muted">{t('fix.residualsTitle')}</caption>
                <thead>
                  <tr className="border-b border-divider">
                    <th scope="col" className="py-2 pr-3 text-left text-label font-strong text-text-muted">
                      {t('fix.colLine')}
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right text-label font-strong text-text-muted">
                      {t('fix.colZn')}
                    </th>
                    <th scope="col" className="py-2 text-right text-label font-strong text-text-muted">
                      {t('fix.colResidual')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {fix.reductions.map((r, i) => (
                    <tr key={i} className={i > 0 ? 'border-t border-divider' : undefined}>
                      <th scope="row" className="py-2 pr-3 text-left text-body font-body text-text">
                        <span className="numerals mr-2 text-text-muted">{i + 1}</span>
                        {bodyName(r.body)}
                      </th>
                      <td className="numerals py-2 pr-3 text-right text-body text-numeral-fg">{astro.formatBearing(r.zn)}</td>
                      <td className="numerals py-2 text-right text-body text-numeral-fg">{Math.abs(fix.residualsNm[i] ?? 0).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </ResultPanel>
      }
      aside={
        fix ? (
          <FixPlot
            lines={fix.lines.map((l, i) => ({ ...local(l.point), zn: l.zn, number: String(i + 1), label: bodyName(fix.reductions[i]?.body) }))}
            ellipse={{ a: fix.ellipse.semiMajorNm, b: fix.ellipse.semiMinorNm, orientationDeg: fix.ellipse.orientationDeg }}
            dr={lastDr ? local(lastDr) : null}
            caption={t('plot.fixCaption', { count: fix.lines.length })}
          />
        ) : null
      }
    />
  )
}
