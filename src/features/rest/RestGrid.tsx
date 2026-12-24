import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { haptics } from '@/data/platform/haptics'
import { cn } from '@/design/cn'
import { formatTimeOfDay } from '@/domain/jobOrders'
import { REST_STEP, type WorkBlock, isWorkAt, paintWork } from '@/domain/restHours'

/** Four hours a row, as watches run; three where four would make a half hour narrower than a 48 dp touch target. */
const COLUMNS = { wide: 8, narrow: 6 } as const
const WIDE_FROM = COLUMNS.wide * 48 + 2

export interface RestGridProps {
  /** null: nothing is recorded yet (the first mark starts the record). */
  work: readonly WorkBlock[] | null
  /** The ship's day in minutes: 1440, or 1380 / 1500 when the clocks change. */
  length: number
  /** Minutes from 00:00 at which "now" is, while the day is on; later work is drawn as planned. */
  now: number | null
  onChange: (work: WorkBlock[]) => void
  label: string
}

/**
 * The day in half hours, marked by tapping or by dragging across them. A drag paints what the first half hour
 * becomes: work over rest, or rest over work. Vertical movement scrolls the page and marks nothing. One tab
 * stop; arrow keys move, Space or Enter marks.
 */
export function RestGrid({ work, length, now, onChange, label }: RestGridProps) {
  const { t } = useTranslation('rest')
  const root = useRef<HTMLDivElement>(null)
  const drag = useRef<{ from: number; to: number; paint: 'work' | 'rest'; pointer: number } | null>(null)
  /** The pointer has marked already: its click must not mark again. */
  const handled = useRef(false)
  const [preview, setPreview] = useState<WorkBlock[] | null>(null)
  const [focus, setFocus] = useState(0)
  const shown = preview ?? work
  const cells = Math.ceil(length / REST_STEP)
  const [columns, setColumns] = useState<number>(COLUMNS.wide)
  useLayoutEffect(() => {
    const node = root.current
    if (!node) return
    const fit = (): void => {
      const width = node.clientWidth
      if (width > 0) setColumns(width < WIDE_FROM ? COLUMNS.narrow : COLUMNS.wide)
    }
    fit()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(fit)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const painted = useCallback(
    (from: number, to: number, paint: 'work' | 'rest') => {
      const first = Math.min(from, to) * REST_STEP
      const last = Math.min(length, (Math.max(from, to) + 1) * REST_STEP)
      return paintWork(work ?? [], first, last, paint, length)
    },
    [work, length],
  )
  const paintOf = (cell: number): 'work' | 'rest' => (work && isWorkAt(work, cell * REST_STEP) ? 'rest' : 'work')

  const cellAt = (event: PointerEvent): number | null => {
    const node = root.current?.ownerDocument.elementFromPoint?.(event.clientX, event.clientY)
    const value = node instanceof Element ? node.closest('[data-cell]')?.getAttribute('data-cell') : null
    return value && root.current?.contains(node ?? null) ? Number(value) : null
  }
  const down = (event: PointerEvent, cell: number): void => {
    if (event.button !== 0 || drag.current) return
    // Touch pointers are captured by the first cell: release it, so the others are found under the finger.
    const target = event.target as Element
    if (target.hasPointerCapture?.(event.pointerId)) target.releasePointerCapture(event.pointerId)
    drag.current = { from: cell, to: cell, paint: paintOf(cell), pointer: event.pointerId }
    handled.current = false
    setFocus(cell)
    setPreview(painted(cell, cell, drag.current.paint))
  }
  const move = (event: PointerEvent): void => {
    const d = drag.current
    if (!d || d.pointer !== event.pointerId) return
    const cell = cellAt(event)
    if (cell === null || cell === d.to) return
    d.to = cell
    void haptics.selection()
    setPreview(painted(d.from, cell, d.paint))
  }
  const finish = (event: PointerEvent, commit: boolean): void => {
    const d = drag.current
    if (!d || d.pointer !== event.pointerId) return
    drag.current = null
    setPreview(null)
    if (!commit) return
    handled.current = true
    onChange(painted(d.from, d.to, d.paint))
  }
  const click = (cell: number): void => {
    // Keyboard and TalkBack send a click without a pointer; a finger or mouse was dealt with on release.
    if (handled.current) {
      handled.current = false
      return
    }
    onChange(painted(cell, cell, paintOf(cell)))
  }
  const onKeyDown = (event: KeyboardEvent): void => {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? cells - 1 : steps[event.key] !== undefined ? focus + steps[event.key]! : null
    if (next === null || next < 0 || next >= cells) return
    event.preventDefault()
    handled.current = false
    setFocus(next)
    root.current?.querySelector<HTMLElement>(`[data-cell="${next}"]`)?.focus()
  }

  return (
    <div
      ref={root}
      role="group"
      aria-label={label}
      data-testid="rest-grid"
      data-recorded={work !== null}
      onKeyDown={onKeyDown}
      onPointerMove={move}
      onPointerUp={(e) => finish(e, true)}
      onPointerCancel={(e) => finish(e, false)}
      onPointerLeave={(e) => finish(e, true)}
      // A drag across marks, a drag up or down scrolls. The browser cancels the pointer when it scrolls.
      className="flex touch-pan-y flex-col gap-1.5 select-none"
    >
      {Array.from({ length: Math.ceil(cells / columns) }, (_, row) => (
        <div key={row} className={cn('grid overflow-hidden rounded-field border', shown ? 'border-border bg-surface-inset' : 'border-dashed border-edge bg-surface')} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {Array.from({ length: Math.min(columns, cells - row * columns) }, (_, column) => {
            const cell = row * columns + column
            const minute = cell * REST_STEP
            const on = shown !== null && isWorkAt(shown, minute)
            const planned = on && now !== null && minute >= now
            const end = Math.min(length, minute + REST_STEP)
            return (
              <button
                key={cell}
                type="button"
                data-cell={cell}
                data-state={shown === null ? 'none' : on ? (planned ? 'planned' : 'work') : 'rest'}
                tabIndex={cell === focus ? 0 : -1}
                aria-pressed={on}
                aria-label={t('grid.cell', { start: formatTimeOfDay(minute), end: formatTimeOfDay(end) })}
                onPointerDown={(e) => down(e, cell)}
                onClick={() => click(cell)}
                onFocus={() => setFocus(cell)}
                className={cn(
                  'numerals relative h-12 min-w-0 cursor-pointer text-left text-label focus-visible:z-10 focus-visible:-outline-offset-3',
                  column > 0 && 'border-l',
                  on ? (planned ? 'border-surface/60 bg-accent-muted font-strong text-accent-text' : 'border-surface/30 bg-accent font-strong text-on-accent') : 'text-text-muted',
                  !on && (column % 2 === 0 ? 'border-edge/50' : 'border-divider'),
                )}
              >
                {column % 2 === 0 ? <span className="pointer-events-none absolute top-1.5 left-1.5">{String(Math.floor(minute / 60)).padStart(2, '0')}</span> : null}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
