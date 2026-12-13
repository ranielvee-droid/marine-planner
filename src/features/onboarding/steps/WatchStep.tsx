import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { haptics } from '@/data/platform/haptics'
import { IconButton, Numeral, RadioCardGroup } from '@/design/components'
import { ICON_SIZES, ICON_STROKE, Minus, Plus, TriangleAlert } from '@/design/icons'
import { WATCH_PATTERNS, type WatchBlock, type WatchPattern } from '@/domain/types'

import { WATCH_STEP_MIN, blocksFor, formatMinuteOfDay, nudgeBlock, validateWatch } from '../model'
import { StepHeader } from '../parts'
import type { StepProps } from '../stepProps'
import { WatchStrip } from '../WatchStrip'

export function WatchStep({ draft, update, headingId }: StepProps) {
  const { t } = useTranslation('onboarding')
  const watch = draft.watch
  const error = validateWatch(watch)

  const choose = (pattern: WatchPattern): void => {
    update((d) => ({ ...d, watch: { pattern, blocks: blocksFor(pattern, d.watch.blocks.length === 2 ? d.watch.blocks : null) } }))
  }
  const nudge = (index: number, edge: 'start' | 'end', delta: number): void => {
    void haptics.selection()
    update((d) => ({ ...d, watch: { ...d.watch, blocks: d.watch.blocks.map((b, i) => (i === index ? nudgeBlock(b, edge, delta) : b)) } }))
  }

  return (
    <div className="flex flex-col gap-6">
      <StepHeader id={headingId} title={t('watch.title')} intro={t('watch.intro')} />
      <PatternPicker value={watch.pattern} onChange={choose} />
      <WatchStrip blocks={watch.blocks} />
      {watch.pattern === 'custom' ? (
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 @lg:grid-cols-2">
            {watch.blocks.map((block, index) => (
              <BlockEditor key={index} index={index} block={block} onNudge={(edge, delta) => nudge(index, edge, delta)} />
            ))}
          </div>
          {error ? (
            <p role="alert" className="flex items-start gap-1.5 text-label font-strong text-status-overdue-fg">
              <TriangleAlert aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
              <span>{t(`errors.${error}`)}</span>
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function PatternPicker({ value, onChange }: { value: WatchPattern; onChange: (pattern: WatchPattern) => void }) {
  const { t } = useTranslation('onboarding')
  const describe = (pattern: WatchPattern): ReactNode => {
    if (pattern === 'none') return t('watch.noneDescription')
    if (pattern === 'custom') return t('watch.customDescription')
    return (
      <span className="flex flex-wrap gap-x-3">
        {blocksFor(pattern, null).map((b) => (
          <span key={b.startMin} className="numerals">
            {t('watch.range', { start: formatMinuteOfDay(b.startMin), end: formatMinuteOfDay(b.endMin) })}
          </span>
        ))}
      </span>
    )
  }
  return (
    <RadioCardGroup
      label={t('watch.patternLabel')}
      className="@md:grid-cols-2"
      value={value}
      onChange={onChange}
      options={WATCH_PATTERNS.map((pattern) => ({ value: pattern, title: t(`watch.patterns.${pattern}`), description: describe(pattern) }))}
    />
  )
}

function BlockEditor({ index, block, onNudge }: { index: number; block: WatchBlock; onNudge: (edge: 'start' | 'end', delta: number) => void }) {
  const { t } = useTranslation('onboarding')
  const name = t(index === 0 ? 'watch.block.first' : 'watch.block.second')
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 rounded-card border border-border bg-surface p-4">
      <legend className="float-left mb-1 w-full text-body-lg font-strong text-text">{name}</legend>
      {(['start', 'end'] as const).map((edge) => {
        const edgeName = t(edge === 'start' ? 'watch.block.start' : 'watch.block.end')
        const value = edge === 'start' ? block.startMin : block.endMin
        return (
          <div key={edge} className="clear-both flex min-w-0 items-center gap-2">
            <span className="min-w-0 flex-1 text-body text-text-muted">{edgeName}</span>
            <IconButton icon={Minus} variant="outlined" label={t('watch.block.earlier', { edge: edgeName, block: name })} onClick={() => onNudge(edge, -WATCH_STEP_MIN)} />
            <Numeral value={formatMinuteOfDay(value)} size="m" maxChars={5} className="justify-center px-1" aria-live="polite" />
            <IconButton icon={Plus} variant="outlined" label={t('watch.block.later', { edge: edgeName, block: name })} onClick={() => onNudge(edge, WATCH_STEP_MIN)} />
          </div>
        )
      })}
    </fieldset>
  )
}
