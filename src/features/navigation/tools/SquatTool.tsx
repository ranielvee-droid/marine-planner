import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { Segmented, Slider, StatusChip } from '@/design/components'
import type { Water } from '@/lib/bridge/squat'

import { DataTable } from '../components/DataTable'
import { FieldRow, FormGroup } from '../components/inputs'
import { NumField } from '../components/NumField'
import { ResultPanel } from '../components/result'
import { ToolLayout } from '../components/ToolLayout'
import { useDebounced, useNavSettings } from '../hooks'
import { DEMO, isDemo } from '../model'
import { parseNumber } from '../parse'
import { Picture } from '../pictures/Picture'
import { SquatPicture } from '../pictures/SquatPicture'
import { computeSquat, LIMITS, type SquatForm } from '../toolCalc'
import { resultState } from '../working'

export default function SquatTool() {
  const { t } = useTranslation('navigation')
  const { nav, remember } = useNavSettings()
  const location = useLocation()
  const [f, setF] = useState<SquatForm>(() => {
    const text = (v: number | null): string => (v === null ? '' : String(v))
    return isDemo(location.search) ? { ...DEMO.squat, water: 'open' } : { depth: '', tide: '', draught: text(nav.draughtM), cb: text(nav.blockCoefficient), speed: '', allowance: '', minimum: text(nav.minUkcM), water: 'open' }
  })
  const set = (key: keyof SquatForm) => (text: string) => setF((prev) => ({ ...prev, [key]: text }))
  const form = useDebounced(f, 60)
  const calc = useMemo(() => computeSquat(form), [form])
  const ready = calc.status === 'ready' ? calc : null
  const r = ready?.result
  const m = (v: number): string => `${v.toFixed(2).replace('-', '−')} m`
  const typed = parseNumber(f.speed, LIMITS.speed)
  const speed = typed.ok ? typed.value : 0
  const warnings = r ? [...(r.verdict === 'aground' ? [t('squat.agroundText')] : []), ...r.warnings] : undefined

  return (
    <ToolLayout
      pictures
      testId="nav-squat"
      form={
        <>
          <FormGroup title={t('squat.waterTitle')}>
            <FieldRow>
              <NumField label={t('squat.depth')} value={f.depth} onChange={set('depth')} limits={LIMITS.depth} unit="m" testId="nav-depth" />
              <NumField label={t('squat.tide')} value={f.tide} onChange={set('tide')} limits={LIMITS.tide} unit="m" hint={t('squat.tideHint')} testId="nav-tide-height" />
            </FieldRow>
            <Segmented
              label={t('squat.water')}
              fullWidth
              options={[
                { value: 'open', label: t('squat.open') },
                { value: 'confined', label: t('squat.confined') },
              ]}
              value={f.water}
              onChange={(water: Water) => setF((prev) => ({ ...prev, water }))}
            />
          </FormGroup>
          <FormGroup title={t('squat.shipTitle')}>
            <FieldRow>
              <NumField label={t('squat.draught')} value={f.draught} onChange={set('draught')} limits={LIMITS.draught} unit="m" hint={t('squat.draughtHint')} onCommit={(draughtM) => remember({ draughtM })} testId="nav-draught" />
              <NumField label={t('squat.cb')} value={f.cb} onChange={set('cb')} limits={LIMITS.cb} hint={t('squat.cbHint')} onCommit={(blockCoefficient) => remember({ blockCoefficient })} testId="nav-cb" />
              <NumField label={t('squat.speed')} value={f.speed} onChange={set('speed')} limits={LIMITS.speed} unit="kn" testId="nav-speed" />
              <NumField label={t('squat.allowance')} value={f.allowance} onChange={set('allowance')} limits={LIMITS.allowance} unit="m" hint={t('squat.allowanceHint')} testId="nav-allowance" />
              <NumField label={t('squat.minimum')} value={f.minimum} onChange={set('minimum')} limits={LIMITS.minUkc} unit="m" hint={t('squat.minimumHint')} onCommit={(minUkcM) => remember({ minUkcM })} testId="nav-min-ukc" />
            </FieldRow>
          </FormGroup>
        </>
      }
      result={
        <ResultPanel
          testId="nav-squat-result"
          state={resultState(calc)}
          picture={
            ready && r ? (
              <Picture
              plain
            testId="nav-squat-view"
            title={t('squat.pictureTitle')}
            caption={t('squat.pictureCaption')}
            controls={<Slider label={t('squat.speed')} min={0} max={25} step={0.5} value={Math.min(25, speed)} onChange={(v) => set('speed')(String(v))} valueText={`${speed} kn`} data-testid="nav-squat-speed" />}
          >
            <SquatPicture result={r} draught={ready.draught} minimum={ready.minimum} words={{ label: t('squat.pictureLabel', { ukc: m(r.ukc) }), ukc: t('squat.clearance', { ukc: m(r.ukc) }), minimum: ready.minimum === null ? '' : t('squat.minimumMark', { metres: m(ready.minimum) }), bow: t('squat.bow') }} />
          </Picture>
            ) : undefined
          }
          value={r ? r.ukc.toFixed(2).replace('-', '−') : undefined}
          unit="m"
          label={t('squat.ukc')}
          status={r ? r.verdict === 'aground' ? <StatusChip kind="overdue" label={t('squat.aground')} /> : r.verdict === 'below' ? <StatusChip kind="overdue" label={t('squat.below')} /> : r.verdict === 'ok' ? <StatusChip kind="ok" label={t('squat.ok')} /> : undefined : undefined}
          facts={
            r
              ? [
                  { id: 'depth', label: t('squat.waterDepth'), value: m(r.waterDepth), numeric: true },
                  { id: 'static', label: t('squat.staticUkc'), value: m(r.staticUkc), numeric: true },
                  { id: 'squat', label: t('squat.squat'), value: m(r.squat), numeric: true },
                  { id: 'end', label: t('squat.end'), value: t(`squat.ends.${r.end}`) },
                  ...(r.maxSpeed === null ? [] : [{ id: 'max', label: t('squat.maxSpeed'), value: r.maxSpeed === 0 ? t('squat.noSpeed') : r.maxSpeed > 30 ? t('squat.anySpeed') : `${(Math.floor(r.maxSpeed * 10) / 10).toFixed(1)} kn`, numeric: r.maxSpeed > 0 && r.maxSpeed <= 30 }]),
                ]
              : undefined
          }
          warnings={warnings}
          steps={ready?.working}
          data={r ? { ukc: r.ukc.toFixed(4), squat: r.squat.toFixed(4), verdict: r.verdict } : undefined}
        >
          {ready ? <DataTable testId="nav-squat-table" caption={t('squat.tableTitle')} head={[t('squat.speedShort'), t('squat.squatShort'), t('squat.ukcShort')]} rows={ready.table.map((row) => ({ key: String(row.speed), strong: Math.abs(row.speed - ready.speed) < 1e-9, cells: [<span className="numerals">{row.speed} kn</span>, m(row.squat), m(row.ukc)] }))} /> : null}
          <p className="text-label text-text-muted">{t('squat.note')}</p>
        </ResultPanel>
      }
    />
  )
}
