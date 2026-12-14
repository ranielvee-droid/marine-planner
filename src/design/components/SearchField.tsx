import { forwardRef, useEffect, useId, useImperativeHandle, useRef, useState, type InputHTMLAttributes } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '../cn'
import { DURATIONS_MS } from '../motion'
import { getMotionTier, useRichMotion } from '../motionTier'
import { ICON_SIZES, ICON_STROKE, Search, X } from '../icons'

export interface SearchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange' | 'size' | 'type'> {
  /** Accessible name ("Search certificates"). Shown above the box unless `hideLabel`. */
  label: string
  /** Search boxes usually carry their meaning in the icon and placeholder; the label stays for screen readers. */
  hideLabel?: boolean
  /** The query. Changing it from outside (e.g. a reset) updates the box. */
  value: string
  /** Called with the query once typing pauses for `debounceMs`; at once on clear. */
  onChange: (query: string) => void
  /** Default 250 ms. 0 = every keystroke. */
  debounceMs?: number
  /**
   * Matches for the current query. While the query is not empty, a polite live region announces
   * "12 results" / "No results" once the count settles.
   */
  resultCount?: number
  /** Custom announcement ("3 certificates"). */
  formatResultCount?: (count: number) => string
  /** Show the count under the box as well (it is always announced). */
  showResultCount?: boolean
  /** Focus the box with "/" (DeX keyboard shortcut, DESIGN.md §8). */
  slashShortcut?: boolean
  containerClassName?: string
}

/** How long the count must be stable before it is announced, so fast typing doesn't chatter. */
const ANNOUNCE_DELAY_MS = 400

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

/**
 * Search box: 56 dp, leading Search 24, a 48 dp "Clear search" button while there is text (a search
 * query is not saved data, so a one-tap clear is fine here). Escape clears; the change is debounced;
 * the result count is announced politely.
 */
export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField(
  {
    label,
    hideLabel = true,
    value,
    onChange,
    debounceMs = 250,
    resultCount,
    formatResultCount,
    showResultCount = false,
    slashShortcut = false,
    placeholder,
    id,
    className,
    containerClassName,
    disabled,
    onKeyDown,
    ...rest
  },
  ref,
) {
  const { t } = useTranslation('kit')
  const autoId = useId()
  const inputId = id ?? `search-${autoId}`
  const countId = `${inputId}-count`
  const inputRef = useRef<HTMLInputElement>(null)
  useImperativeHandle(ref, () => inputRef.current as HTMLInputElement)
  const [text, setText] = useState(value)
  const [lastValue, setLastValue] = useState(value)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  })

  // The parent changed the query (a reset, a deep link): show it.
  if (value !== lastValue) {
    setLastValue(value)
    setText(value)
  }

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  const emit = (next: string, immediate: boolean): void => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    if (immediate || debounceMs <= 0) {
      onChangeRef.current(next)
      return
    }
    timer.current = setTimeout(() => {
      timer.current = null
      onChangeRef.current(next)
    }, debounceMs)
  }

  // Rich tier: the cleared query dissolves (a decorative, aria-hidden copy fades out over the empty
  // box) while the box is already empty and typing again works at once. Search only: autosaved fields
  // never get a one-tap clear.
  const rich = useRichMotion()
  const [ghost, setGhost] = useState<{ text: string; id: number } | null>(null)
  useEffect(() => {
    if (!ghost) return
    const timer = setTimeout(() => setGhost(null), DURATIONS_MS.base + 40)
    return () => clearTimeout(timer)
  }, [ghost])

  const clear = (): void => {
    if (text && getMotionTier() === 'rich') setGhost((prev) => ({ text, id: (prev?.id ?? 0) + 1 }))
    setText('')
    emit('', true)
    inputRef.current?.focus()
  }

  useEffect(() => {
    if (!slashShortcut) return
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return
      event.preventDefault()
      inputRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [slashShortcut])

  // The live region text, settled: only announced while there is a query.
  const countText =
    typeof resultCount === 'number' ? (formatResultCount ? formatResultCount(resultCount) : resultCount === 0 ? t('search.noResults') : t('search.results', { count: resultCount })) : ''
  const [announced, setAnnounced] = useState('')
  const wanted = text.trim() ? countText : ''
  useEffect(() => {
    const handle = setTimeout(() => setAnnounced(wanted), ANNOUNCE_DELAY_MS)
    return () => clearTimeout(handle)
  }, [wanted])

  const hasText = text.length > 0
  return (
    <div role="search" className={cn('flex min-w-0 flex-col gap-1', containerClassName)}>
      <label htmlFor={inputId} className={hideLabel ? 'visually-hidden' : 'text-label font-strong text-text-muted'}>
        {label}
      </label>
      <div
        className={cn(
          // An inset well like every field (styles.ts fieldBoxClass): surface-inset + inset shadow + 1 dp edge;
          // focus draws the 2 dp accent frame without moving the content. Night keeps its 2 dp frame.
          'flex h-14 min-h-14 w-full items-center gap-2 rounded-field border pl-4 transition-colors duration-(--duration-1) ease-out night:border-2',
          rich && 'relative',
          hasText ? 'pr-1' : 'pr-4',
          disabled
            ? 'border-border bg-disabled-bg text-disabled-fg'
            : 'border-edge bg-surface-inset text-text shadow-(--shadow-soft-inset) focus-within:border-accent focus-within:shadow-[inset_0_0_0_1px_var(--color-accent)] night:border-border-strong night:focus-within:border-accent night:focus-within:shadow-none',
          'has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus-ring',
        )}
      >
        <Search aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text-muted" />
        <input
          ref={inputRef}
          id={inputId}
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
          value={text}
          disabled={disabled}
          placeholder={placeholder ?? t('search.placeholder')}
          aria-describedby={showResultCount && wanted ? countId : undefined}
          onChange={(event) => {
            if (ghost) setGhost(null)
            setText(event.target.value)
            emit(event.target.value, false)
          }}
          onKeyDown={(event) => {
            onKeyDown?.(event)
            if (event.defaultPrevented) return
            if (event.key === 'Escape' && text) {
              // Only swallow Escape when there is something to clear, so an empty box still lets a sheet close.
              event.preventDefault()
              event.stopPropagation()
              clear()
            }
            if (event.key === 'Enter') {
              emit(text, true)
            }
          }}
          className={cn(
            'h-full min-w-0 flex-1 bg-transparent text-body text-inherit outline-none placeholder:text-text-muted focus-visible:outline-none disabled:cursor-not-allowed',
            '[&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none',
            // The placeholder waits until the dissolving query has gone, so the two never overlap.
            rich && ghost && 'placeholder:opacity-0',
            className,
          )}
          {...rest}
        />
        {rich && ghost && !hasText ? (
          <span
            key={ghost.id}
            aria-hidden
            data-testid="search-dissolve"
            className="motion-dissolve pointer-events-none absolute inset-y-0 right-4 left-12 flex items-center overflow-hidden text-body whitespace-pre text-text"
          >
            {ghost.text}
          </span>
        ) : null}
        {hasText && !disabled ? (
          <button
            type="button"
            onClick={clear}
            aria-label={t('search.clear')}
            title={t('search.clear')}
            className="inline-flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-button text-text-muted transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed"
          >
            <X aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />
          </button>
        ) : null}
      </div>
      {showResultCount && wanted ? (
        <p id={countId} aria-hidden className="m-0 text-label text-text-muted">
          {wanted}
        </p>
      ) : null}
      <span role="status" aria-live="polite" aria-atomic="true" className="visually-hidden" data-testid="search-announcer">
        {announced}
      </span>
    </div>
  )
})
