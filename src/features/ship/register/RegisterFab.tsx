import { useEffect, useRef, useState, type RefObject } from 'react'

import { Button, IconButton, PRESS_LIFT, useToastStore } from '@/design/components'
import { cn } from '@/design/cn'
import { Plus } from '@/design/icons'
import { EXTENDED_FAB_QUERY, useFabOnScroll, useMediaQuery } from '@/features/certificates/layoutHooks'

/**
 * Bottom padding a phone register list keeps under its last row: the 56 dp FAB plus 16 dp of air, on top
 * of the FAB's own 16 dp offset (Documents' clearance, final review #6), so the last row scrolls clear.
 */
export const FAB_CLEARANCE = 'pb-22'

export interface RegisterFabProps {
  /** An element inside the scrolling list: the FAB listens to its nearest scrolling ancestor. */
  anchor: RefObject<HTMLElement | null>
  /** Off while the list is empty (the empty state carries the one Add). */
  enabled: boolean
  label: string
  onAdd: () => void
  testId: string
}

/**
 * The register's Add on phone, the same as Documents: 16 dp above the bottom bar, extended ("Add
 * equipment") at the top of the list on windows of 400 dp and wider, a 56 dp icon FAB once scrolled (and
 * from the start on narrower phones), hidden while the list scrolls down, and out of the way while a
 * snackbar shows. Rows keep their status placard on the left on phone, so the FAB never covers one; and
 * when the extended FAB would sit on any row text in the first viewport, it rests as the icon FAB instead.
 */
export function RegisterFab({ anchor, enabled, label, onAdd, testId }: RegisterFabProps) {
  const scrolled = useFabOnScroll(anchor, enabled)
  const roomForExtended = useMediaQuery(EXTENDED_FAB_QUERY)
  const boxRef = useRef<HTMLDivElement>(null)
  const toastShowing = useToastStore((s) => s.toasts.length > 0)
  const extendedFits = useExtendedFits(anchor, boxRef, enabled && roomForExtended && scrolled === 'extended' && !toastShowing)
  const fab = scrolled === 'extended' && (!roomForExtended || !extendedFits) ? 'icon' : scrolled
  const hidden = fab === 'hidden' || toastShowing
  return (
    <div
      ref={boxRef}
      className={cn(
        'fixed right-[calc(var(--spacing)*4+var(--safe-right))] bottom-[calc(var(--spacing)*20+var(--safe-bottom))] z-30 transition-[translate,opacity] duration-(--duration-2) ease-out motion-reduce:transition-none',
        hidden && 'pointer-events-none translate-y-[calc(100%+var(--spacing)*24)] opacity-0',
      )}
      aria-hidden={hidden || undefined}
      data-fab={hidden ? 'hidden' : fab}
      data-fab-rest={extendedFits ? 'extended' : 'icon'}
    >
      {fab === 'icon' ? (
        <IconButton {...PRESS_LIFT} icon={Plus} variant="filled" size="lg" label={label} onClick={onAdd} tabIndex={hidden ? -1 : undefined} className="rounded-fab" data-testid={testId} />
      ) : (
        <Button {...PRESS_LIFT} variant="primary" size="lg" leadingIcon={Plus} onClick={onAdd} tabIndex={hidden ? -1 : undefined} className="rounded-fab" data-testid={testId}>
          {label}
        </Button>
      )}
    </div>
  )
}

/** True when `a` and `b` overlap by more than a hair. */
function overlaps(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1
}

/**
 * Whether the extended FAB, where it rests, leaves every line of list text in the first viewport clear
 * (final review #1: no status or row text under the FAB at rest). Measured from the text itself (its
 * line boxes), not the row boxes, so the empty right side of a short row still counts as free. Measured
 * again whenever the list changes size (filters, a new row, rotation).
 */
function useExtendedFits(anchor: RefObject<HTMLElement | null>, box: RefObject<HTMLElement | null>, active: boolean): boolean {
  const [fits, setFits] = useState(true)
  // The extended width, kept once seen: while the icon FAB stands in, the test still uses the extended size.
  const extendedWidth = useRef(0)
  // A passive effect: the list's own ref (the anchor, a parent) is attached only after child layout effects.
  useEffect(() => {
    if (!active) return
    const root = anchor.current
    const fabBox = box.current
    if (!root || !fabBox || typeof document.createRange !== 'function') return
    const measure = (): void => {
      const shown = fabBox.getBoundingClientRect()
      if (shown.width === 0) return
      if (shown.width > shown.height * 1.5) extendedWidth.current = shown.width
      const width = extendedWidth.current || shown.width
      const fab = new DOMRect(shown.right - width, shown.top, width, shown.height)
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      const range = document.createRange()
      let clear = true
      for (let node = walker.nextNode(); node && clear; node = walker.nextNode()) {
        if (!node.textContent?.trim() || fabBox.contains(node)) continue
        const parent = node.parentElement
        if (!parent || parent.closest('[aria-hidden="true"], .visually-hidden')) continue
        const outer = parent.getBoundingClientRect()
        if (outer.bottom < fab.top || outer.top > fab.bottom) continue
        range.selectNodeContents(node)
        for (const rect of Array.from(range.getClientRects())) {
          if (overlaps(rect, fab)) {
            clear = false
            break
          }
        }
      }
      setFits(clear)
    }
    let alive = true
    const again = (): void => {
      if (alive) measure()
    }
    measure()
    // Webfonts change the line boxes without resizing the list: measure again once they are in.
    void document.fonts?.ready.then(again)
    const frame = requestAnimationFrame(again)
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(again) : null
    observer?.observe(root)
    return () => {
      alive = false
      cancelAnimationFrame(frame)
      observer?.disconnect()
    }
  }, [anchor, box, active])
  return fits
}
