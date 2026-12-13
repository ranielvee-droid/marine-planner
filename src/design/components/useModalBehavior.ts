import { useEffect, useId, useRef, type KeyboardEvent, type RefObject } from 'react'

import { focusableIn } from './focus'
import { useOverlayStore } from './overlayStore'

export interface ModalBehaviorOptions {
  open: boolean
  onClose: () => void
  panelRef: RefObject<HTMLElement | null>
  /** Element to focus first; defaults to the first focusable control, else the panel. */
  initialFocusRef?: RefObject<HTMLElement | null>
}

/**
 * The modal contract shared by Dialog, Sheet and the full-screen ImageViewer:
 * - registers in the overlay stack, so Android Back closes it first;
 * - makes everything behind it inert and locks body scroll;
 * - moves focus in on open and returns it to the opener on close;
 * - returns the keydown handler for the panel: Escape closes, Tab is trapped (wrapping).
 */
export function useModalBehavior({ open, onClose, panelRef, initialFocusRef }: ModalBehaviorOptions): (event: KeyboardEvent<HTMLElement>) => void {
  const id = useId()
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const overlayId = id
    useOverlayStore.getState().push({ id: overlayId, close: () => onCloseRef.current() })
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    // Everything behind the modal leaves the tab order and the accessibility tree (aria-modal alone is
    // not honoured by every screen reader). Only siblings this modal made inert are restored.
    const host = panelRef.current?.closest('body > *') ?? null
    const madeInert: Element[] = []
    for (const sibling of Array.from(document.body.children)) {
      if (sibling === host || sibling.hasAttribute('inert') || sibling.tagName === 'SCRIPT') continue
      sibling.setAttribute('inert', '')
      madeInert.push(sibling)
    }
    const frame = requestAnimationFrame(() => {
      const panel = panelRef.current
      if (!panel) return
      const target = initialFocusRef?.current ?? focusableIn(panel)[0] ?? panel
      target.focus()
    })
    return () => {
      cancelAnimationFrame(frame)
      for (const sibling of madeInert) sibling.removeAttribute('inert')
      useOverlayStore.getState().remove(overlayId)
      document.body.style.overflow = overflow
      if (opener && opener.isConnected) opener.focus()
    }
  }, [open, id, initialFocusRef, panelRef])

  return (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      onCloseRef.current()
      return
    }
    if (event.key !== 'Tab') return
    const panel = panelRef.current
    if (!panel) return
    // Move focus ourselves so the trap also holds when focus sits on a roving item (tabindex=-1)
    // or on the panel itself: the next/previous real tab stop in DOM order, wrapping at the ends.
    // stopPropagation: a sheet opened from a dialog is a React child of it, so the outer trap must not run too.
    event.preventDefault()
    event.stopPropagation()
    const items = focusableIn(panel)
    if (items.length === 0) {
      panel.focus()
      return
    }
    const active = document.activeElement
    const inside = active instanceof HTMLElement && active !== panel && panel.contains(active)
    const follows = (item: HTMLElement): boolean => Boolean(active && active.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING)
    let target: HTMLElement | undefined
    if (!inside) target = event.shiftKey ? items[items.length - 1] : items[0]
    else if (event.shiftKey) target = [...items].reverse().find((item) => item !== active && !follows(item)) ?? items[items.length - 1]
    else target = items.find((item) => item !== active && follows(item)) ?? items[0]
    target?.focus()
  }
}
