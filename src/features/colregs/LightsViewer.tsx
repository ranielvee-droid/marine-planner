import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { haptics } from '@/data/platform/haptics'
import { Button, Card, CardTitle, Figures, IconButton, PageContainer, PillGroup, Segmented, Slider, Toggle } from '@/design/components'
import { cn } from '@/design/cn'
import { Eye, EyeOff, ICON_SIZES, ICON_STROKE, Moon, Pause, Rotate3d, ScrollText, Sun } from '@/design/icons'
import { VESSELS, type VesselType, type VesselVariant, arcDegrees, isLit, norm180, seenFrom } from '@/domain/colregs/vessels'

import { lightRows, litKey, rowName, useSceneWords } from './lightWords'
import { rulePath } from './model'
import { ArcPlan } from './scene/ArcPlan'
import { ShipStage } from './scene/ShipStage'
import { usePlayer } from './scene/usePlayer'
import { useTurn } from './scene/useTurn'

export interface LightsView {
  aspect: number
  lit: boolean
  outline: boolean
}

export interface LightsViewerProps {
  type: VesselType
  variant: VesselVariant
  view: LightsView
  onView: (next: Partial<LightsView>) => void
  onVariant: (id: string) => void
}

/** One vessel to walk round: the ship, the plan of her lights with the eye of the observer, and what is seen from there. */
export function LightsViewer({ type, variant, view, onView, onVariant }: LightsViewerProps) {
  const { t } = useTranslation('colregs')
  const navigate = useNavigate()
  const words = useSceneWords()
  const { variants, rule } = VESSELS[type]
  const { lit, outline } = view
  // Once round her takes 12 seconds; the place it started from stays in `view.aspect`.
  const tour = usePlayer({ end: 360, rate: 30, step: 30 })
  const aspect = norm180(view.aspect + (tour.ended ? 0 : tour.at))
  const [grabbed, setGrabbed] = useState(false)

  const { seek } = tour
  const goTo = useCallback(
    (next: number) => {
      if (lit && litKey(variant, next) !== litKey(variant, aspect)) void haptics.selection()
      seek(0)
      onView({ aspect: norm180(next) })
    },
    [aspect, lit, onView, seek, variant],
  )
  const turn = useTurn(useCallback((degrees: number) => goTo(aspect + degrees), [goTo, aspect]))
  const from = `${Math.abs(Math.round(aspect))}°, ${t(`seenFrom.${seenFrom(aspect)}`)}`
  const seen = words(variant, aspect, lit)
  const rows = lightRows(variant)

  return (
    <PageContainer variant="dashboard" className="flex flex-col gap-4" data-testid="lights-viewer" data-vessel={type}>
      <div>
        <h2 data-detail-heading tabIndex={-1} className="text-headline font-strong text-text outline-none">
          {t(`vessel.${type}.name`)}
        </h2>
        <p className="mt-1 max-w-[68ch] text-body text-text-muted">
          <Figures text={t(`vessel.${type}.note`)} />
        </p>
      </div>
      {variants.length > 1 ? (
        <PillGroup label={t('lights.variant')} options={variants.map((v) => ({ value: v.id, label: t(`vessel.${type}.as.${v.id}`) }))} value={variant.id} onChange={onVariant} layout="auto" testId="lights-variants" />
      ) : null}
      <Card as="section" padding="none" className="overflow-hidden" aria-label={t('lights.stage')}>
        <div
          className={cn('relative h-[clamp(220px,36dvh,300px)] medium:h-[clamp(240px,44dvh,420px)] touch-pan-y overflow-hidden select-none [@media(max-height:480px)]:h-[62dvh]', grabbed ? 'cursor-grabbing' : 'cursor-grab')}
          {...turn}
          onPointerDown={(e) => {
            setGrabbed(true)
            turn.onPointerDown(e)
          }}
          onPointerUp={(e) => {
            setGrabbed(false)
            turn.onPointerUp(e)
          }}
          data-testid="lights-stage"
        >
          <ShipStage variant={variant} aspect={aspect} lit={lit} outline={outline} label={seen} />
          <IconButton
            icon={tour.playing ? Pause : Rotate3d}
            label={t(tour.playing ? 'lights.stop' : 'lights.walk')}
            variant="outlined"
            className="absolute right-3 bottom-3"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => (tour.playing ? tour.pause() : tour.play())}
            data-testid="lights-walk"
          />
        </div>
        <div className="flex flex-col gap-3 px-5 pt-4 pb-5">
          <p className="text-body-lg text-pretty text-text" aria-live="polite" data-testid="lights-seen">
            {seen}
          </p>
          <Slider label={t('lights.where')} min={-180} max={180} origin={0} value={Math.round(aspect)} onChange={goTo} valueText={from} ticks={[-112.5, 0, 112.5]} data-testid="lights-aspect" />
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Segmented
              label={t('lights.time')}
              options={[
                { value: 'lit', label: t('lights.atNight'), icon: Moon },
                { value: 'day', label: t('lights.byDay'), icon: Sun },
              ]}
              value={lit ? 'lit' : 'day'}
              onChange={(value) => onView({ lit: value === 'lit' })}
              appearance="track"
            />
            {lit ? <Toggle label={t('lights.outline')} checked={outline} onChange={(value) => onView({ outline: value })} /> : null}
          </div>
        </div>
      </Card>
      <div className="grid gap-4 @container medium:grid-cols-2">
        <Card as="section" aria-labelledby="lights-plan-title" className="flex flex-col gap-3">
          <CardTitle id="lights-plan-title" as="h3">
            {t('lights.planTitle')}
          </CardTitle>
          <ArcPlan hull={variant.hull} lights={variant.lights} aspect={aspect} onAspect={goTo} label={t('lights.where')} className="mx-auto max-w-80" />
          <p className="text-label text-text-muted">{t('lights.planHint')}</p>
        </Card>
        <Card as="section" aria-labelledby="lights-list-title" className="flex flex-col gap-3">
          <CardTitle id="lights-list-title" as="h3">
            {t('lights.shows')}
          </CardTitle>
          <ul className="m-0 flex list-none flex-col p-0" data-testid="lights-rows">
            {rows.map((row) => {
              const on = isLit(row.arc, aspect)
              return (
                <li key={row.key} className="flex min-h-14 items-center gap-3 border-b border-divider py-2 last:border-b-0">
                  <span className="min-w-0 flex-1">
                    <span className={cn('block text-body', on ? 'font-strong text-text' : 'text-text-muted')}>{rowName(t, row)}</span>
                    <span className="block text-label text-text-muted">
                      <Figures text={t('lights.arc', { degrees: arcDegrees(row.arc) })} />
                    </span>
                  </span>
                  <span className={cn('inline-flex shrink-0 items-center gap-1.5 text-label', on ? 'font-strong text-accent-text' : 'text-text-muted')} data-state={on ? 'seen' : 'hidden'}>
                    {on ? <Eye aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} /> : <EyeOff aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} />}
                    {t(on ? 'lights.visible' : 'lights.notVisible')}
                  </span>
                </li>
              )
            })}
          </ul>
          <p className="text-body text-text">
            <span className="font-strong">{t('lights.dayShapes')}</span> {variant.shapes.length > 0 ? t('lights.shapeList', { list: variant.shapes.map((s) => t(`shape.${s.shape}`)).join(', ') }) : t('lights.noShapes')}
          </p>
        </Card>
      </div>
      <div>
        <Button variant="tonal" leadingIcon={ScrollText} onClick={() => void navigate(rulePath(String(rule)))} data-testid="lights-rule">
          {t('openRule', { rule })}
        </Button>
      </div>
      <p className="max-w-[68ch] text-label text-text-muted">{t('lights.disclaimer')}</p>
    </PageContainer>
  )
}
