import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Card, InlineNotice, KeyValue, Numeral, Readout, toast, type KeyValueRow } from '@/design/components'
import { cn } from '@/design/cn'
import { ListChecks, Save } from '@/design/icons'
import { groupSteps, useIncompleteText, type DisplayStep, type ResultState, type WorkingStep } from '../working'

/**
 * The working: a text button with ListChecks that discloses every step as a register table (labels left,
 * figures mono and right-aligned), section by section, with the fixed cross-check sentence (DESIGN.md §11).
 */
export function WorkingSteps({ steps, defaultOpen = false, testId = 'nav-working' }: { steps: readonly DisplayStep[]; defaultOpen?: boolean; testId?: string }) {
  const { t } = useTranslation('navigation')
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  const sections = groupSteps(steps)
  return (
    <div className="flex flex-col gap-2" data-testid={testId}>
      <Button variant="ghost" leadingIcon={ListChecks} aria-expanded={open} aria-controls={`${id}-steps`} onClick={() => setOpen((v) => !v)} className="self-start" data-testid={`${testId}-toggle`}>
        {open ? t('working.hide') : t('working.show')}
      </Button>
      {open ? (
        <div id={`${id}-steps`} className="flex flex-col gap-5" data-testid={`${testId}-steps`}>
          {sections.map((section, index) => (
            <section key={`${section.group}-${index}`} aria-labelledby={`${id}-g${index}`} data-group={section.group}>
              <h4 id={`${id}-g${index}`} className="mb-1 text-label font-strong text-text-muted">
                {t(`working.groups.${section.group}`, { defaultValue: t('working.groups.other') })}
              </h4>
              <table className="w-full border-collapse">
                <caption className="sr-only">{t(`working.groups.${section.group}`, { defaultValue: t('working.groups.other') })}</caption>
                <thead className="sr-only">
                  <tr>
                    <th scope="col">{t('working.step')}</th>
                    <th scope="col">{t('working.value')}</th>
                  </tr>
                </thead>
                <tbody>
                  {section.steps.map((s, i) => {
                    // A value in words ("lower limb half a diameter above…") wraps in the UI face; figures stay mono on one line.
                    const prose = /[a-z]{5,}/.test(s.value)
                    return (
                      <tr key={`${s.key}-${i}`} data-step={s.key} className={cn('align-baseline', i > 0 && 'border-t border-divider')}>
                        <th scope="row" className={cn('py-2 pr-4 text-left text-body font-body text-text', prose ? 'w-1/2' : 'min-w-40')}>
                          {s.label}
                        </th>
                        <td className={cn('py-2 text-right text-body', prose ? 'text-text' : 'numerals whitespace-nowrap text-numeral-fg')}>{s.value}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </section>
          ))}
          <p className="text-label text-text-muted">{t('common:disclaimer.crossCheck')}</p>
        </div>
      ) : null}
    </div>
  )
}

export interface ResultPanelProps {
  state: ResultState
  /** The Readout: the one primary figure. */
  value?: string
  unit?: string
  qualifier?: string
  label: ReactNode
  maxChars?: number
  meta?: ReactNode
  status?: ReactNode
  facts?: readonly KeyValueRow[]
  warnings?: readonly string[]
  steps?: readonly WorkingStep[]
  /** Extra content under the facts (a residuals table, a note). */
  children?: ReactNode
  /** Replaces the Readout once the result is ready (a fix shows a position: two lines in one well). */
  figure?: ReactNode
  onSave?: () => Promise<boolean>
  /** Changes whenever the result changes, so "Saved" resets for a new result. */
  resultKey?: string
  testId: string
  /** Raw figures for tests and e2e (data-* attributes on the panel). */
  data?: Record<string, string | number | undefined>
}

/**
 * The result: one raised container holding the Readout (instrument well), the key figures, the core's
 * warnings, the working and "Save to log" (the view's one primary). Before the inputs are complete it shows
 * "—" and names what is missing; a calculation the core refuses shows its reason.
 */
export function ResultPanel({ state, value, unit, qualifier, label, maxChars, meta, status, facts, warnings, steps, children, figure, onSave, resultKey, testId, data }: ResultPanelProps) {
  const { t } = useTranslation('navigation')
  const incompleteText = useIncompleteText()
  const [saving, setSaving] = useState(false)
  const [savedKey, setSavedKey] = useState<string | null>(null)
  const ready = state.status === 'ready'
  const saved = ready && savedKey !== null && savedKey === resultKey
  const dataAttrs = Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [`data-${k}`, v === undefined ? undefined : String(v)]))
  return (
    <Card as="section" aria-label={typeof label === 'string' ? label : undefined} data-testid={testId} data-state={state.status} {...dataAttrs} className="flex flex-col gap-4">
      {ready && figure ? (
        figure
      ) : (
      <Readout
        value={ready && value !== undefined ? value : '—'}
        unit={ready ? unit : undefined}
        qualifier={ready ? qualifier : undefined}
        label={label}
        maxChars={maxChars}
        meta={ready ? meta : undefined}
        status={ready ? status : undefined}
        instrumentWell
        data-testid={`${testId}-readout`}
      />
      )}
      {state.status === 'incomplete' ? (
        <p className="text-body text-text-muted" data-testid={`${testId}-incomplete`}>
          {incompleteText(state.missing)}
        </p>
      ) : null}
      {state.status === 'loading' ? <p className="text-body text-text-muted">{t('result.loading')}</p> : null}
      {state.status === 'error' ? (
        <InlineNotice kind="caution" title={t('result.cannotTitle')} data-testid={`${testId}-error`}>
          {state.message}
        </InlineNotice>
      ) : null}
      {ready && facts && facts.length ? <KeyValue rows={facts} layout="inline" width="full" data-testid={`${testId}-facts`} /> : null}
      {ready ? children : null}
      {ready && warnings && warnings.length ? (
        <div className="flex flex-col gap-2" data-testid={`${testId}-warnings`}>
          {warnings.map((w) => (
            <InlineNotice key={w} kind="caution" compact>
              {w}
            </InlineNotice>
          ))}
        </div>
      ) : null}
      {ready && steps && steps.length ? <WorkingSteps steps={steps} testId={`${testId}-working`} /> : null}
      {onSave ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-divider pt-4">
          <Button
            variant="primary"
            leadingIcon={Save}
            disabled={saved}
            loading={saving}
            busyLabel={t('save.busy')}
            successLabel={t('save.done')}
            success={saved}
            data-testid={`${testId}-save`}
            onClick={() => {
              if (saving) return
              if (!ready) {
                toast({ message: t('save.needsResult'), kind: 'info' })
                return
              }
              setSaving(true)
              void onSave()
                .then((ok) => {
                  if (ok) setSavedKey(resultKey ?? 'saved')
                })
                .finally(() => setSaving(false))
            }}
          >
            {saved ? t('save.done') : t('save.action')}
          </Button>
        </div>
      ) : null}
    </Card>
  )
}

/**
 * A position as the Readout of a fix: latitude and longitude on two value lines in one instrument well,
 * then the ledger line, the label, and the meta (DESIGN.md §11 anatomy).
 */
export function PositionReadout({ lat, lon, label, meta, testId }: { lat: string; lon: string; label: ReactNode; meta?: ReactNode; testId?: string }) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id} data-readout="" data-testid={testId} className="flex min-w-0 flex-col">
      <div className="flex min-h-24 min-w-0 flex-col justify-end rounded-[10px] border border-border bg-surface-inset px-4 py-3 shadow-(--shadow-soft-inset) night:rounded-none night:border-0 night:bg-transparent night:p-0">
        <Numeral value={lat} size="l" className="block" />
        <Numeral value={lon} size="l" className="block" />
        <div aria-hidden className="my-2 h-px w-full bg-divider" />
        <span id={id} className="text-body font-strong text-text">
          {label}
        </span>
        {meta ? <div className="mt-1 text-label text-text-muted">{meta}</div> : null}
      </div>
    </div>
  )
}
