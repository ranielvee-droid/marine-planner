import { forwardRef, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject, type WheelEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { haptics } from '@/data/platform/haptics'

import { cn } from '../cn'
import {
  addDaysYmd,
  clampYmd,
  daysInMonth,
  formatYmdDisplay,
  isValidYmd,
  localTodayYmd,
  longMonthNames,
  offsetYmd,
  parseLenientDate,
  parseYmdParts,
  shortMonthNames,
  toYmd,
  type Ymd,
  type YmdOffset,
} from '../dates'
import { Calendar, ChevronDown, ChevronUp, ICON_SIZES, ICON_STROKE, X } from '../icons'
import { inSentence } from '../mask'
import { Button } from './Button'
import { FieldFrame } from './Field'
import { FilterPill } from './FilterPill'
import { Sheet } from './Sheet'
import { fieldBoxClass } from './styles'
import { TextField } from './TextField'
import { Toggle } from './Toggle'

/** A caller-supplied quick pick: a fixed date, or an offset from `from` (default: today). */
export interface DateQuickPick {
  label: string
  value?: Ymd
  offset?: YmdOffset
  from?: Ymd
}

/** `'today'`, `'yesterday'` or a caller pick such as `{ label: '+5 years', offset: { years: 5 }, from: issueDate }`. */
export type DateQuick = 'today' | 'yesterday' | DateQuickPick

export interface DateFieldChange {
  /** True when the officer chose "No expiry" (value is then null). */
  noExpiry: boolean
}

export interface DateFieldProps {
  label: string
  /** `YYYY-MM-DD` or null. */
  value: Ymd | null
  /** One callback per committed change, so an autosaved record gets one write. */
  onChange: (value: Ymd | null, change: DateFieldChange) => void
  hint?: ReactNode
  /** Names the problem and the fix. Sets aria-invalid and role=alert. */
  error?: ReactNode
  required?: boolean
  disabled?: boolean
  /** Autosave slot at the right of the label. */
  autosave?: ReactNode
  /** Earliest and latest selectable dates (inclusive). */
  min?: Ymd
  max?: Ymd
  /** Quick chips in the sheet. */
  quick?: readonly DateQuick[]
  /** "Today" for the chips and the picker's starting point (ship date). Default: the device date. */
  today?: Ymd
  /** Where the picker starts when the value is empty. Default: today, clamped to min/max. */
  defaultPickerDate?: Ymd
  /** Offer a "No expiry" switch in the sheet. */
  allowNoExpiry?: boolean
  /** The stored "No expiry" flag (value is null while it is on). */
  noExpiry?: boolean
  /**
   * Offer "Clear <label>" inside the sheet. Never shown as a one-tap X on the field (Phase 1 finding
   * A-F2: a one-tap clear wiped autosaved data), so clearing always takes two deliberate taps.
   */
  clearable?: boolean
  /** Typed entry inside the sheet, for keyboards in DeX (default true). */
  allowTyping?: boolean
  placeholder?: string
  sheetTitle?: string
  id?: string
  className?: string
}

const DEFAULT_YEARS_BACK = 100

const DEFAULT_YEARS_AHEAD = 50

function resolveQuick(pick: DateQuick, today: Ymd, t: (key: string) => string): { label: string; value: Ymd } | null {
  if (pick === 'today') return { label: t('date.today'), value: today }
  if (pick === 'yesterday') return { label: t('date.yesterday'), value: addDaysYmd(today, -1) }
  if (pick.value && isValidYmd(pick.value)) return { label: pick.label, value: pick.value }
  if (pick.offset) {
    const from = pick.from && isValidYmd(pick.from) ? pick.from : today
    return { label: pick.label, value: offsetYmd(from, pick.offset) }
  }
  return null
}

/**
 * Date field (DESIGN.md §7 "date field"): a read-only 56 dp field showing `DD Mon YYYY` in the numeral
 * face that opens a Sheet picker. Native `<input type="date">` is banned (its popup ignores tokens).
 * The sheet has day / month / year spin columns (touch: chevrons, drag, wheel; keyboard: arrows,
 * PageUp/PageDown, Home/End), optional quick chips, an optional "No expiry" switch, optional clear, and
 * a lenient typed entry for DeX keyboards. Nothing is saved until "Set date".
 */
export const DateField = forwardRef<HTMLButtonElement, DateFieldProps>(function DateField(
  {
    label,
    value,
    onChange,
    hint,
    error,
    required,
    disabled,
    autosave,
    min,
    max,
    quick,
    today: todayProp,
    defaultPickerDate,
    allowNoExpiry = false,
    noExpiry = false,
    clearable = false,
    allowTyping = true,
    placeholder,
    sheetTitle,
    id,
    className,
  },
  ref,
) {
  const { t, i18n } = useTranslation('kit')
  const autoId = useId()
  const fieldId = id ?? `df-${autoId}`
  const labelId = `${fieldId}-label`
  const valueId = `${fieldId}-value`
  const hintId = `${fieldId}-hint`
  const errorId = `${fieldId}-error`
  const [open, setOpen] = useState(false)
  // Focus lands on the day column when the sheet opens (not on the close button).
  const initialRef = useRef<HTMLDivElement>(null)
  const locale = i18n.language || 'en'
  const validValue = isValidYmd(value) ? value : null
  const shown = allowNoExpiry && noExpiry ? t('date.noExpiry') : validValue ? formatYmdDisplay(validValue, locale) : null

  const commit = (next: Ymd | null, nextNoExpiry: boolean): void => {
    setOpen(false)
    if (next === validValue && nextNoExpiry === (allowNoExpiry && noExpiry)) return
    void haptics.selection()
    onChange(next, { noExpiry: nextNoExpiry })
  }

  return (
    <>
      <FieldFrame
        id={fieldId}
        label={label}
        labelAs="span"
        labelId={labelId}
        hint={hint}
        error={error}
        required={required}
        labelAside={autosave}
        hintId={hintId}
        errorId={errorId}
        className={cn('group/field', className)}
      >
        <button
          ref={ref}
          id={fieldId}
          type="button"
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-labelledby={`${labelId} ${valueId}`}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          aria-invalid={error ? true : undefined}
          aria-required={required || undefined}
          data-value={validValue ?? ''}
          onClick={() => setOpen(true)}
          className={cn(fieldBoxClass({ error: Boolean(error), disabled }), 'cursor-pointer text-left', !disabled && 'hover:bg-state-hover')}
        >
          <span
            id={valueId}
            className={cn('min-w-0 flex-1 truncate text-body', shown ? 'text-inherit' : 'text-text-muted', validValue && !(allowNoExpiry && noExpiry) && 'numerals')}
          >
            {shown ?? placeholder ?? t('date.placeholder')}
          </span>
          <Calendar aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text-muted" />
        </button>
      </FieldFrame>
      <Sheet open={open} onClose={() => setOpen(false)} title={sheetTitle ?? label} initialFocusRef={initialRef}>
        {open ? (
          <DatePickerPanel
            label={label}
            value={validValue}
            noExpiry={allowNoExpiry && noExpiry}
            allowNoExpiry={allowNoExpiry}
            clearable={clearable && (validValue !== null || (allowNoExpiry && noExpiry))}
            allowTyping={allowTyping}
            min={min}
            max={max}
            quick={quick}
            today={todayProp && isValidYmd(todayProp) ? todayProp : localTodayYmd()}
            defaultPickerDate={defaultPickerDate}
            locale={locale}
            firstColumnRef={initialRef}
            onCancel={() => setOpen(false)}
            onCommit={commit}
          />
        ) : null}
      </Sheet>
    </>
  )
})

interface DatePickerPanelProps {
  label: string
  value: Ymd | null
  noExpiry: boolean
  allowNoExpiry: boolean
  clearable: boolean
  allowTyping: boolean
  min?: Ymd
  max?: Ymd
  quick?: readonly DateQuick[]
  today: Ymd
  defaultPickerDate?: Ymd
  locale: string
  firstColumnRef: RefObject<HTMLDivElement | null>
  onCancel: () => void
  onCommit: (value: Ymd | null, noExpiry: boolean) => void
}

/** The sheet body. Mounted only while open, so every opening starts from the stored value. */
function DatePickerPanel({ label, value, noExpiry, allowNoExpiry, clearable, allowTyping, min, max, quick, today, defaultPickerDate, locale, firstColumnRef, onCancel, onCommit }: DatePickerPanelProps) {
  const { t } = useTranslation('kit')
  const lo = min && isValidYmd(min) ? min : null
  const hi = max && isValidYmd(max) ? max : null
  const start = clampYmd(value ?? (defaultPickerDate && isValidYmd(defaultPickerDate) ? defaultPickerDate : today), lo, hi)
  const [draft, setDraft] = useState<Ymd>(start)
  const [draftNoExpiry, setDraftNoExpiry] = useState(noExpiry)
  const [typed, setTyped] = useState('')
  const [typedError, setTypedError] = useState<string | null>(null)
  const parts = parseYmdParts(draft) ?? { year: 2000, month: 1, day: 1 }
  const todayYear = parseYmdParts(today)?.year ?? 2000
  const minParts = lo ? parseYmdParts(lo) : null
  const maxParts = hi ? parseYmdParts(hi) : null
  const yearMin = minParts?.year ?? Math.min(todayYear - DEFAULT_YEARS_BACK, parts.year)
  const yearMax = maxParts?.year ?? Math.max(todayYear + DEFAULT_YEARS_AHEAD, parts.year)
  const monthMin = minParts && parts.year === minParts.year ? minParts.month : 1
  const monthMax = maxParts && parts.year === maxParts.year ? maxParts.month : 12
  const dayMin = minParts && parts.year === minParts.year && parts.month === minParts.month ? minParts.day : 1
  const dayMax = Math.min(daysInMonth(parts.year, parts.month), maxParts && parts.year === maxParts.year && parts.month === maxParts.month ? maxParts.day : 31)
  const shortMonths = shortMonthNames(locale)
  const longMonths = longMonthNames(locale)
  const picks = (quick ?? []).map((pick) => resolveQuick(pick, today, t)).filter((pick): pick is { label: string; value: Ymd } => pick !== null && clampYmd(pick.value, lo, hi) === pick.value)

  const setPart = (part: 'year' | 'month' | 'day', next: number): void => {
    const y = part === 'year' ? next : parts.year
    const m = part === 'month' ? next : parts.month
    const d = part === 'day' ? next : parts.day
    const candidate = clampYmd(toYmd(y, m, d), lo, hi)
    if (candidate !== draft) void haptics.selection()
    setDraft(candidate)
    setTypedError(null)
  }

  const rangeError = (candidate: Ymd): string | null => {
    if (lo && candidate < lo) return t('date.tooEarly', { min: formatYmdDisplay(lo, locale) })
    if (hi && candidate > hi) return t('date.tooLate', { max: formatYmdDisplay(hi, locale) })
    return null
  }

  const onTyped = (text: string): void => {
    setTyped(text)
    const parsed = parseLenientDate(text, locale)
    if (parsed && !rangeError(parsed)) {
      setDraft(parsed)
      setDraftNoExpiry(false)
      setTypedError(null)
    } else if (typedError && (!text.trim() || parsed)) {
      setTypedError(parsed ? rangeError(parsed) : null)
    }
  }

  const checkTyped = (): Ymd | null | false => {
    if (!typed.trim()) return null
    const parsed = parseLenientDate(typed, locale)
    if (!parsed) {
      setTypedError(t('date.typeError'))
      return false
    }
    const outside = rangeError(parsed)
    if (outside) {
      setTypedError(outside)
      return false
    }
    return parsed
  }

  const submit = (): void => {
    if (draftNoExpiry) {
      onCommit(null, true)
      return
    }
    const fromText = checkTyped()
    if (fromText === false) return
    onCommit(fromText ?? draft, false)
  }

  const previewText = draftNoExpiry ? t('date.noExpiry') : formatYmdDisplay(draft, locale)

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 flex flex-col gap-1">
        <span className="text-label font-strong text-text-muted">{t('date.chosen')}</span>
        <output aria-live="polite" className={cn('text-numeral-m text-numeral-fg', !draftNoExpiry && 'numerals')} data-testid="date-preview">
          {previewText}
        </output>
      </p>
      {allowNoExpiry ? (
        <div className="-mx-3">
          <Toggle
            checked={draftNoExpiry}
            onChange={(checked) => {
              setDraftNoExpiry(checked)
              setTypedError(null)
            }}
            label={t('date.noExpiry')}
            description={t('date.noExpiryHint')}
          />
        </div>
      ) : null}
      {!draftNoExpiry ? (
        <>
          <div role="group" aria-label={t('date.columns')} className="grid grid-cols-[1fr_1.4fr_1.4fr] gap-2">
            <DateColumn
              ref={firstColumnRef}
              label={t('date.day')}
              unit={t('date.units.day')}
              value={parts.day}
              min={dayMin}
              max={dayMax}
              pageStep={7}
              display={(n) => String(n).padStart(2, '0')}
              valueText={(n) => String(n)}
              numeric
              onChange={(n) => setPart('day', n)}
            />
            <DateColumn
              label={t('date.month')}
              unit={t('date.units.month')}
              value={parts.month}
              min={monthMin}
              max={monthMax}
              pageStep={3}
              display={(n) => shortMonths[n - 1] ?? String(n)}
              valueText={(n) => longMonths[n - 1] ?? String(n)}
              onChange={(n) => setPart('month', n)}
            />
            <DateColumn
              label={t('date.year')}
              unit={t('date.units.year')}
              value={parts.year}
              min={yearMin}
              max={yearMax}
              pageStep={10}
              display={(n) => String(n)}
              valueText={(n) => String(n)}
              numeric
              onChange={(n) => setPart('year', n)}
            />
          </div>
          {picks.length > 0 ? (
            <div role="group" aria-label={t('date.quickPicks')} className="flex flex-wrap gap-2">
              {picks.map((pick) => (
                <FilterPill
                  key={`${pick.label}-${pick.value}`}
                  label={pick.label}
                  selected={pick.value === draft}
                  aria-pressed={pick.value === draft}
                  onClick={() => {
                    void haptics.selection()
                    setDraft(pick.value)
                    setTyped('')
                    setTypedError(null)
                  }}
                />
              ))}
            </div>
          ) : null}
          {allowTyping ? (
            <TextField
              label={t('date.typeLabel')}
              hint={t('date.typeHint')}
              error={typedError ?? undefined}
              value={typed}
              numeric
              autoComplete="off"
              enterKeyHint="done"
              spellCheck={false}
              onChange={(event) => onTyped(event.target.value)}
              onBlur={() => {
                if (typed.trim()) checkTyped()
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  submit()
                }
              }}
            />
          ) : null}
        </>
      ) : null}
      <div className="flex flex-col gap-2 pt-2 pb-4">
        {clearable ? (
          <div>
            <Button variant="ghost" leadingIcon={X} className="-ml-3" onClick={() => onCommit(null, false)}>
              {t('date.clear', { label: inSentence(label) })}
            </Button>
          </div>
        ) : null}
        {/* Primary action last, 56 dp, at the bottom in thumb reach (DESIGN.md §7 sheet). */}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="secondary" size="lg" onClick={onCancel}>
            {t('date.cancel')}
          </Button>
          <Button variant="primary" size="lg" onClick={submit}>
            {t('date.set')}
          </Button>
        </div>
      </div>
    </div>
  )
}

interface DateColumnProps {
  label: string
  unit: string
  value: number
  min: number
  max: number
  pageStep: number
  display: (n: number) => string
  valueText: (n: number) => string
  numeric?: boolean
  onChange: (n: number) => void
}

/** Pixels of vertical drag per step. */
const DRAG_STEP_PX = 32

/**
 * One spin column (role=spinbutton). Up = later, down = earlier, matching the chevrons and the
 * neighbours drawn above (next) and below (previous). Touch: tap a chevron or neighbour, or drag the
 * value; pointer wheel steps; keyboard: arrows, PageUp/PageDown, Home/End.
 */
const DateColumn = forwardRef<HTMLDivElement, DateColumnProps>(function DateColumn({ label, unit, value, min, max, pageStep, display, valueText, numeric = false, onChange }, ref) {
  const { t } = useTranslation('kit')
  const drag = useRef<{ id: number; y: number; start: number } | null>(null)
  const step = (delta: number): void => {
    const next = Math.min(max, Math.max(min, value + delta))
    if (next !== value) onChange(next)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const map: Record<string, () => number> = {
      ArrowUp: () => value + 1,
      ArrowDown: () => value - 1,
      PageUp: () => value + pageStep,
      PageDown: () => value - pageStep,
      Home: () => min,
      End: () => max,
    }
    const target = map[event.key]
    if (!target) return
    event.preventDefault()
    const next = Math.min(max, Math.max(min, target()))
    if (next !== value) onChange(next)
  }
  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    drag.current = { id: event.pointerId, y: event.clientY, start: value }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const current = drag.current
    if (!current || current.id !== event.pointerId) return
    // Dragging up pushes the column up, bringing the later (upper) value into the band.
    const steps = Math.trunc((current.y - event.clientY) / DRAG_STEP_PX)
    const next = Math.min(max, Math.max(min, current.start + steps))
    if (next !== value) onChange(next)
  }
  const endDrag = (): void => {
    drag.current = null
  }
  const onWheel = (event: WheelEvent<HTMLDivElement>): void => {
    if (event.deltaY === 0) return
    step(event.deltaY < 0 ? 1 : -1)
  }
  const canUp = value < max
  const canDown = value > min
  const chevron = 'flex h-12 w-full cursor-pointer items-center justify-center gap-1 rounded-button text-text-muted transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed disabled:cursor-not-allowed disabled:text-disabled-fg disabled:hover:bg-transparent'
  return (
    <div className="flex min-w-0 flex-col items-stretch">
      <span aria-hidden className="pb-1 text-center text-label font-strong text-text-muted">
        {label}
      </span>
      <button type="button" tabIndex={-1} className={chevron} disabled={!canUp} aria-label={t('date.later', { unit })} onClick={() => step(1)}>
        <ChevronUp aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} />
        <span aria-hidden className={cn('text-label', numeric && 'numerals')}>
          {canUp ? display(value + 1) : ''}
        </span>
      </button>
      <div
        ref={ref}
        role="spinbutton"
        tabIndex={0}
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuetext={valueText(value)}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onWheel={onWheel}
        className="flex h-14 cursor-ns-resize touch-none items-center justify-center rounded-button border-2 border-accent bg-selection text-body-lg font-strong text-text select-none night:border-border-strong"
      >
        <span className={cn(numeric && 'numerals')}>{display(value)}</span>
      </div>
      <button type="button" tabIndex={-1} className={chevron} disabled={!canDown} aria-label={t('date.earlier', { unit })} onClick={() => step(-1)}>
        <span aria-hidden className={cn('text-label', numeric && 'numerals')}>
          {canDown ? display(value - 1) : ''}
        </span>
        <ChevronDown aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} />
      </button>
    </div>
  )
})
