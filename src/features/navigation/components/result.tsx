import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { opensSoftKeyboard } from '@/app/shell/useSoftKeyboardOpen'
import { Button, Card, InlineNotice, KeyValue, Numeral, Readout, toast, type KeyValueRow } from '@/design/components'
import { cn } from '@/design/cn'
import { ArrowDown, ListChecks, Save } from '@/design/icons'
import { REDUCED_MOTION_QUERY } from '@/design/motionTier'

import { groupSteps, presentStep, useIncompleteText, type DisplayStep, type ResultState, type WorkingStep } from '../working'
import { FigureText } from './figures'
import { useToolSlots } from './toolSlots'

/** Words that make a step value prose ("lower limb half a diameter above…"), once qualifiers are set aside. */
const PROSE = /[a-z]{5,}/
const QUALIFIER_WORDS = /\b(?:Toward|Away|High|Low|Nil)\b/g

/** A step's value: prose wraps in the UI face; figures stay one mono token, qualifier words in the UI face. */
function StepValue({ value }: { value: string }) {
  const prose = PROSE.test(value.replace(QUALIFIER_WORDS, ''))
  if (prose) return <>{value}</>
  return <FigureText text={value} />
}

/**
 * The working: every step as a register table (labels left, figures mono and right-aligned), section by
 * section, with the fixed cross-check sentence (DESIGN.md §11). By default a text button with ListChecks
 * discloses it; with `collapsible` false (the log entry, under its own "Working" heading) it is always shown.
 */
export function WorkingSteps({
  steps,
  defaultOpen = false,
  collapsible = true,
  testId = 'nav-working',
}: {
  steps: readonly DisplayStep[]
  defaultOpen?: boolean
  collapsible?: boolean
  testId?: string
}) {
  const { t } = useTranslation('navigation')
  const [openState, setOpen] = useState(defaultOpen)
  const open = !collapsible || openState
  const id = useId()
  const sections = groupSteps(steps.map(presentStep))
  return (
    <div className="flex flex-col gap-2" data-testid={testId}>
      {collapsible ? (
        <Button variant="ghost" leadingIcon={ListChecks} aria-expanded={open} aria-controls={`${id}-steps`} onClick={() => setOpen((v) => !v)} className="self-start" data-testid={`${testId}-toggle`}>
          {open ? t('working.hide') : t('working.show')}
        </Button>
      ) : null}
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
                    const prose = PROSE.test(s.value.replace(QUALIFIER_WORDS, ''))
                    return (
                      <tr key={`${s.key}-${i}`} data-step={s.key} className={cn('align-baseline', i > 0 && 'border-t border-divider')}>
                        <th scope="row" className={cn('py-2 pr-4 text-left text-body font-body text-text', prose ? 'w-1/2' : 'min-w-40')}>
                          {s.label}
                        </th>
                        <td className={cn('py-2 text-right text-body', prose ? 'text-text' : 'whitespace-nowrap text-text')}>
                          <StepValue value={s.value} />
                        </td>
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
  /** A word unit ("nm"), set at half the value's size. A degree sign belongs in `value`. */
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
  /** The result in one line for the phone strip, when it is not `value unit qualifier` (a fix). */
  stripFigure?: string
  onSave?: () => Promise<boolean>
  /** Changes whenever the result changes, so "Saved" resets for a new result. */
  resultKey?: string
  testId: string
  /** Raw figures for tests and e2e (data-* attributes on the panel). */
  data?: Record<string, string | number | undefined>
}

/**
 * The Readout's value line as the navigation results set it (craft rules C8, C9): the figure's mono
 * tracking tightened so "4.1" reads as one number, a word unit at half the value's size, and the qualifier
 * the same size as the unit, sentence case. Targets the kit Numeral's parts (value, unit span, qualifier
 * span) from outside; see the kit request in the navigation report.
 */
const READOUT_LINE = cn(
  '[&>div:first-child>span:first-child>.numerals]:tracking-[-0.06em]',
  '[&>div:first-child>span:first-child>.numerals>span:last-child:not(.motion-digit)]:ml-2 [&>div:first-child>span:first-child>.numerals>span:last-child:not(.motion-digit)]:text-[0.5em] [&>div:first-child>span:first-child>.numerals>span:last-child:not(.motion-digit)]:tracking-normal',
  '[&>div:first-child>span:first-child>span:last-child:not(.numerals)]:text-[1.75rem] [&>div:first-child>span:first-child>span:last-child:not(.numerals)]:leading-none',
)

/**
 * The result: one raised container holding the Readout (instrument well), the key figures, the core's
 * warnings, the working and "Save to log" (the view's one primary). Before the inputs are complete it shows
 * "—" and names what is missing; a calculation the core refuses shows its reason. On wide screens the
 * working moves beside the result, open (ToolLayout); on stacked layouts a one-line strip keeps the result in
 * view while the officer works the form.
 */
export function ResultPanel({ state, value, unit, qualifier, label, maxChars, meta, status, facts, warnings, steps, children, figure, stripFigure, onSave, resultKey, testId, data }: ResultPanelProps) {
  const { t } = useTranslation('navigation')
  const incompleteText = useIncompleteText()
  const slots = useToolSlots()
  const cardRef = useRef<HTMLDivElement | null>(null)
  const [saving, setSaving] = useState(false)
  const [savedKey, setSavedKey] = useState<string | null>(null)
  const ready = state.status === 'ready'
  const saved = ready && savedKey !== null && savedKey === resultKey
  const dataAttrs = Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [`data-${k}`, v === undefined ? undefined : String(v)]))
  const hasSteps = ready && steps && steps.length > 0
  const working = hasSteps ? (
    slots.working ? (
      createPortal(<WorkingSteps steps={steps} defaultOpen testId={`${testId}-working`} />, slots.working)
    ) : (
      <WorkingSteps steps={steps} testId={`${testId}-working`} />
    )
  ) : null
  const strip =
    ready && slots.strip
      ? createPortal(
          <ResultStrip
            target={cardRef}
            label={typeof label === 'string' ? label : ''}
            figure={stripFigure ?? (value !== undefined ? `${value}${unit ? `\u00A0${unit}` : ''}` : '')}
            qualifier={stripFigure ? undefined : qualifier}
            testId={`${testId}-strip`}
          />,
          slots.strip,
        )
      : null
  return (
    <Card ref={cardRef} as="section" tabIndex={-1} aria-label={typeof label === 'string' ? label : undefined} data-testid={testId} data-state={state.status} {...dataAttrs} className="flex scroll-mt-6 flex-col gap-4 outline-none">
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
          className={READOUT_LINE}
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
      {working}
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
      {strip}
    </Card>
  )
}

/** True while a field that opens the soft keyboard has focus (the strip steps aside for the keyboard). */
function useTextFieldFocused(): boolean {
  const [focused, setFocused] = useState(() => typeof document !== 'undefined' && opensSoftKeyboard(document.activeElement))
  useEffect(() => {
    const update = (): void => setFocused(opensSoftKeyboard(document.activeElement))
    const onFocusOut = (event: FocusEvent): void => setFocused(opensSoftKeyboard(event.relatedTarget as Element | null))
    document.addEventListener('focusin', update)
    document.addEventListener('focusout', onFocusOut)
    return () => {
      document.removeEventListener('focusin', update)
      document.removeEventListener('focusout', onFocusOut)
    }
  }, [])
  return focused
}

/** True while a good part of the element is on screen (its first 160 dp, or all of a shorter one). */
function useMostlyInView(target: RefObject<HTMLElement | null>): boolean {
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = target.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return
        setInView(entry.isIntersecting && entry.intersectionRect.height >= Math.min(160, entry.boundingClientRect.height * 0.9))
      },
      { threshold: [0, 0.05, 0.1, 0.2, 0.3, 0.5, 0.75, 1] },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [target])
  return inView
}

/**
 * The result in one line, pinned above the tab bar while the full result is out of view (stacked layouts).
 * A 48 dp raised key: tapping it scrolls to the result and moves focus there. It steps aside while a text
 * field has focus, so it never covers the field being typed in or the keyboard's edge.
 */
function ResultStrip({ target, label, figure, qualifier, testId }: { target: RefObject<HTMLElement | null>; label: string; figure: string; qualifier?: string; testId: string }) {
  const { t, i18n } = useTranslation('navigation')
  const inView = useMostlyInView(target)
  const typing = useTextFieldFocused()
  if (inView || typing || !figure) return null
  return (
    <div className="border-t border-divider bg-bg px-4 py-2 medium:px-6" data-testid={testId}>
      <Button
        variant="secondary"
        fullWidth
        trailingIcon={ArrowDown}
        className="text-left [&>span:first-child]:flex-1"
        onClick={() => {
          const el = target.current
          if (!el) return
          const reduce = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION_QUERY).matches
          el.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
          el.focus({ preventScroll: true })
        }}
      >
        <span className="flex min-w-0 items-baseline gap-2 whitespace-nowrap">
          <span className="truncate">{label}</span>
          <span className="numerals text-numeral-fg">{figure}</span>
          {qualifier ? <span>{qualifier.toLocaleLowerCase(i18n.language || 'en')}</span> : null}
          <span className="sr-only">{t('result.stripAction')}</span>
        </span>
      </Button>
    </div>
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
        <Numeral value={lat} size="l" className="block tracking-[-0.04em]" />
        <Numeral value={lon} size="l" className="block tracking-[-0.04em]" />
        <div aria-hidden className="my-2 h-px w-full bg-divider" />
        <span id={id} className="text-body font-strong text-text">
          {label}
        </span>
        {meta ? <div className="mt-1 text-label text-text-muted">{meta}</div> : null}
      </div>
    </div>
  )
}
